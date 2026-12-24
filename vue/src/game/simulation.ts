import { directions } from './types'
import { OBJECT_TYPES, UNIT_TYPES } from './config'
import { unloadCargo } from './economy'
import { areEnemies, checkVictory, statisticsFor } from './match'
import { canPlace, canTravel, findRoute } from './navigation'
import type { AttackCommand, DeliverCommand, GatherCommand, Point, StaticObject, Unit, UnitCommand } from './types'
import type { GameState } from '../store/game'

export function enqueue(state: GameState, id: number, command: UnitCommand, append: boolean) {
  if (append && state.commands[id]) state.commands[id]!.push(command)
  else state.commands[id] = [command]
}

export function removeEntity(state: GameState, id: number) {
  state.units = state.units.filter(unit => unit.id !== id)
  state.objects = state.objects.filter(object => object.id !== id)
  state.selectedIds = state.selectedIds.filter(selected => selected !== id)
  if (state.selectedId === id) state.selectedId = state.selectedIds[0] ?? null
  state.usedUnitIds = state.usedUnitIds.filter(used => used !== id)
  state.usedBuildingIds = state.usedBuildingIds.filter(used => used !== id)
  delete state.commands[id]
  for (const [owner, queue] of Object.entries(state.commands)) {
    const remaining = queue?.filter(command =>
      (command.type !== 'attack' || command.targetId !== id) &&
      (command.type !== 'deliver' || command.warehouseId !== id))
    if (!remaining?.length) delete state.commands[Number(owner)]
    else if (remaining.length !== queue?.length) state.commands[Number(owner)] = remaining
  }
}

function walk(state: GameState, unit: Unit, command: UnitCommand, target: Point, seconds: number) {
  command.route ??= findRoute(state, unit, target) ?? []
  const waypoint = command.route[0]
  if (!waypoint) {
    const stationary = state.units.filter(other => other.id === unit.id || !state.commands[other.id]?.length)
    delete command.route
    return stationary.length === state.units.length || !findRoute({ ...state, units: stationary }, unit, target)
  }
  const dx = waypoint.x - unit.position.x
  const dy = waypoint.y - unit.position.y
  const distance = Math.hypot(dx, dy)
  const step = UNIT_TYPES[unit.type].speedPxPerSecond * seconds
  const next = distance <= step ? waypoint : {
    x: unit.position.x + dx * step / distance,
    y: unit.position.y + dy * step / distance,
  }
  if (!canTravel(state, unit.position, next, unit)) {
    delete command.route
    return false
  }
  const stepX = next.x - unit.position.x
  const stepY = next.y - unit.position.y
  if (stepX || stepY) {
    const sector = Math.round(Math.atan2(stepY, stepX) / (Math.PI / 4))
    unit.direction = directions[(sector + 8) % 8]
  }
  unit.position = { ...next }
  if (distance <= step) command.route.shift()
  return !command.route.length
}

function approach(state: GameState, unit: Unit, target: Point, dx: number, dy: number, nearest?: Point, range = 0) {
  if (nearest && canTravel(state, unit.position, nearest, unit)) return { destination: nearest, route: [nearest] }
  const offsets = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]
  const candidates = nearest ? [nearest] : [] as Point[]
  for (let radius = range; radius >= 0; radius -= state.map.cell) {
    for (const [x, y] of offsets) {
      const gap = radius / Math.hypot(x, y)
      candidates.push({ x: target.x + x * (dx + gap), y: target.y + y * (dy + gap) })
    }
  }
  const distance = (p: Point) => Math.hypot(p.x - unit.position.x, p.y - unit.position.y)
  for (const point of candidates.sort((a, b) => distance(a) - distance(b))) {
    const route = findRoute(state, unit, point)
    if (!route) continue
    return { destination: point, route }
  }
}

function approachTarget(state: GameState, unit: Unit, command: AttackCommand | DeliverCommand, target: StaticObject, seconds: number, range: number) {
  const mover = UNIT_TYPES[unit.type]
  const size = UNIT_TYPES[target.type] ?? OBJECT_TYPES[target.type]
  const dx = (mover.width + size.width) / 2
  const dy = (mover.height + size.height) / 2
  const gap = (delta: number, extent: number) => Math.sign(delta) * Math.max(0, Math.abs(delta) - extent)
  const distance = (p: Point) => Math.hypot(
    gap(p.x - target.position.x, dx),
    gap(p.y - target.position.y, dy),
  )
  const inReach = (p: Point) => distance(p) <= range + 1e-6

  if (inReach(unit.position)) {
    delete command.destination
    delete command.route
    return 'arrived'
  }

  if (!command.destination || !inReach(command.destination) ||
      !canPlace(state, command.destination, mover, mover.terrain, unit.id)) {
    const fraction = 1 - range / distance(unit.position)
    const nearest = {
      x: unit.position.x + gap(target.position.x - unit.position.x, dx) * fraction,
      y: unit.position.y + gap(target.position.y - unit.position.y, dy) * fraction,
    }
    const path = approach(state, unit, target.position, dx, dy, nearest, range)
    if (!path) return 'blocked'
    Object.assign(command, path)
  }
  if (!command.destination) return 'blocked'
  if (walk(state, unit, command, command.destination, seconds)) delete command.destination
  return 'moving'
}

function attack(state: GameState, unit: Unit, command: AttackCommand, target: StaticObject | undefined, seconds: number) {
  if (!target?.health || target.groupId === undefined || !areEnemies(state, unit.groupId, target.groupId)) return true
  const attacker = UNIT_TYPES[unit.type]
  const result = approachTarget(state, unit, command, target, seconds, attacker.attackRange)
  if (result !== 'arrived') return result === 'blocked'
  if (unit.cooldown) return false
  target.health = Math.max(0, target.health - attacker.damage)
  unit.cooldown = attacker.attackSpeed
  if (target.health) return false
  const stats = statisticsFor(state, unit.groupId)
  if (UNIT_TYPES[target.type]) stats.unitsDestroyed++
  else stats.buildingsDestroyed++
  removeEntity(state, target.id)
  checkVictory(state)
  return true
}

function deliver(state: GameState, unit: Unit, command: DeliverCommand, seconds: number) {
  if (unit.type !== 'worker' || !unit.cargo) return true
  const warehouse = state.objects.find(object => object.id === command.warehouseId)
  if (warehouse?.type !== 'warehouse' || warehouse.groupId !== unit.groupId || !warehouse.health) return true
  const result = approachTarget(state, unit, command, warehouse, seconds, 5)
  if (result === 'arrived') {
    unloadCargo(state, unit, warehouse)
    checkVictory(state)
  }
  return result !== 'moving'
}

const cargoAmount = (unit: Unit) => Object.values(unit.cargo ?? {}).reduce((sum, amount) => sum + (amount ?? 0), 0)

function moveNear(state: GameState, unit: Unit, command: GatherCommand, target: StaticObject, seconds: number): boolean {
  const actor = UNIT_TYPES[unit.type]
  const size = OBJECT_TYPES[target.type]
  const dx = (actor.width + size.width) / 2 + 5
  const dy = (actor.height + size.height) / 2 + 5
  const inReach = (point: Point) =>
    Math.abs(point.x - target.position.x) <= dx && Math.abs(point.y - target.position.y) <= dy

  if (inReach(unit.position)) {
    delete command.destination
    delete command.route
    return true
  }
  if (!command.destination || !inReach(command.destination) ||
      !canPlace(state, command.destination, actor, actor.terrain, unit.id)) {
    const path = approach(state, unit, target.position, dx, dy)
    if (!path) return false
    Object.assign(command, path)
  }
  if (command.destination && walk(state, unit, command, command.destination, seconds)) {
    delete command.destination
    return inReach(unit.position)
  }
  return false
}

function gather(state: GameState, unit: Unit, command: GatherCommand, seconds: number): boolean {
  if (unit.type !== 'worker') return true
  const source = state.objects.find(object => object.id === command.targetId && OBJECT_TYPES[object.type]?.resource && (object.stock ?? 0) > 0)
  const capacity = unit.cargoCapacity ?? 10
  if (!source && !cargoAmount(unit)) return true
  if (!source || cargoAmount(unit) >= capacity) command.phase = 'warehouse'
  else command.phase ??= 'source'

  if (command.phase === 'warehouse') {
    const warehouses = state.objects.filter(object => object.type === 'warehouse' && object.groupId === unit.groupId)
      .sort((a, b) => Math.hypot(a.position.x - unit.position.x, a.position.y - unit.position.y) -
        Math.hypot(b.position.x - unit.position.x, b.position.y - unit.position.y))
    const warehouse = warehouses.find(object => {
      const size = OBJECT_TYPES[object.type]
      const actor = UNIT_TYPES[unit.type]
      const dx = (actor.width + size.width) / 2 + 5
      const dy = (actor.height + size.height) / 2 + 5
      return Math.abs(unit.position.x - object.position.x) <= dx && Math.abs(unit.position.y - object.position.y) <= dy ||
        Boolean(approach(state, unit, object.position, dx, dy))
    })
    if (!warehouse) return false
    if (!moveNear(state, unit, command, warehouse, seconds)) return false
    unloadCargo(state, unit, warehouse)
    checkVictory(state)
    delete command.destination
    delete command.route
    if (!source || (source.stock ?? 0) <= 0) return true
    command.phase = 'source'
    return false
  }

  if (!source) return true
  if (command.phase === 'source') {
    if (!moveNear(state, unit, command, source, seconds)) return false
    command.phase = 'harvest'
    return false
  }

  command.progress = (command.progress ?? 0) + seconds
  const resource = OBJECT_TYPES[source.type].resource!
  while (command.progress >= 1 && (source.stock ?? 0) > 0 && cargoAmount(unit) < capacity) {
    command.progress -= 1
    source.stock!--
    unit.cargo ??= {}
    unit.cargo[resource] = (unit.cargo[resource] ?? 0) + 1
  }
  if ((source.stock ?? 0) <= 0) state.objects = state.objects.filter(object => object.id !== source.id)
  if ((source.stock ?? 0) <= 0 || cargoAmount(unit) >= capacity) {
    command.phase = 'warehouse'
    delete command.destination
    delete command.route
  }
  return false
}

export function advanceFrame(state: GameState, seconds: number) {
  if (state.status !== 'running') return
  const targets = new Map<number, StaticObject>()
  const needsTargets = Object.values(state.commands).some(queue => queue?.length && queue[0].type !== 'move')
  if (needsTargets) {
    for (const object of state.objects) targets.set(object.id, object)
    for (const unit of state.units) targets.set(unit.id, unit)
  }
  for (const unit of state.units) {
    if (unit.groupId !== state.activeNationId) continue
    if (unit.cooldown) unit.cooldown = Math.max(0, unit.cooldown - seconds)
    const command = state.commands[unit.id]?.[0]
    if (!command) continue
    const finished = command.type === 'move'
      ? walk(state, unit, command, command.target, seconds)
      : command.type === 'gather'
        ? gather(state, unit, command, seconds)
        : command.type === 'deliver'
          ? deliver(state, unit, command, seconds)
          : attack(state, unit, command, targets.get(command.targetId), seconds)
    const queue = state.commands[unit.id]
    if (finished && queue?.[0] === command) {
      queue.shift()
      if (!queue.length) delete state.commands[unit.id]
    }
    if (state.status !== 'running') break
  }
}
