import { areEnemies } from './diplomacy'
import { directions } from './types'
import { OBJECT_TYPES, UNIT_TYPES } from './config'
import { canPlace, canTravel, findRoute } from './navigation'
import type { AttackCommand, Point, StaticObject, Unit, UnitCommand } from './types'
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
    const remaining = queue?.filter(command => command.type !== 'attack' || command.targetId !== id)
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

function approach(state: GameState, unit: Unit, target: Point, dx: number, dy: number, nearest: Point) {
  if (canTravel(state, unit.position, nearest, unit)) return { destination: nearest, route: [nearest] }
  const range = UNIT_TYPES[unit.type].attackRange
  const offsets = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]
  const candidates = [nearest]
  for (let radius = range; radius > 0; radius -= state.map.cell) {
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

function attack(state: GameState, unit: Unit, command: AttackCommand, target: StaticObject | undefined, seconds: number) {
  if (!target || target.health === undefined || !areEnemies(state, unit.groupId, target.groupId)) return true
  const attacker = UNIT_TYPES[unit.type]
  const defender = UNIT_TYPES[target.type] ?? OBJECT_TYPES[target.type]
  const dx = (attacker.width + defender.width) / 2
  const dy = (attacker.height + defender.height) / 2
  const gap = (delta: number, extent: number) => Math.sign(delta) * Math.max(0, Math.abs(delta) - extent)
  const distance = (p: Point) => Math.hypot(
    gap(p.x - target.position.x, dx),
    gap(p.y - target.position.y, dy),
  )
  const inReach = (p: Point) => distance(p) <= attacker.attackRange + 1e-6

  if (inReach(unit.position)) {
    delete command.destination
    delete command.route
    if (!unit.cooldown) {
      target.health = Math.max(0, target.health - attacker.damage)
      unit.cooldown = attacker.attackSpeed
      if (!target.health) removeEntity(state, target.id)
    }
    return !target.health
  }

  if (!command.destination || !inReach(command.destination) ||
      !canPlace(state, command.destination, attacker, attacker.terrain, unit.id)) {
    const fraction = 1 - attacker.attackRange / distance(unit.position)
    const nearest = {
      x: unit.position.x + gap(target.position.x - unit.position.x, dx) * fraction,
      y: unit.position.y + gap(target.position.y - unit.position.y, dy) * fraction,
    }
    const path = approach(state, unit, target.position, dx, dy, nearest)
    if (!path) return true
    Object.assign(command, path)
  }
  if (!command.destination) return true
  if (walk(state, unit, command, command.destination, seconds)) delete command.destination
  return false
}

export function advanceFrame(state: GameState, seconds: number) {
  const targets = new Map<number, StaticObject>()
  const attacking = Object.values(state.commands).some(queue => queue?.[0]?.type === 'attack')
  if (attacking) {
    for (const object of state.objects) targets.set(object.id, object)
    for (const unit of state.units) targets.set(unit.id, unit)
  }
  for (const unit of state.units) {
    if (unit.cooldown) unit.cooldown = Math.max(0, unit.cooldown - seconds)
    const command = state.commands[unit.id]?.[0]
    if (!command) continue
    const finished = command.type === 'move'
      ? walk(state, unit, command, command.target, seconds)
      : attack(state, unit, command, targets.get(command.targetId), seconds)
    const queue = state.commands[unit.id]
    if (finished && queue?.[0] === command) {
      queue.shift()
      if (!queue.length) delete state.commands[unit.id]
    }
  }
}
