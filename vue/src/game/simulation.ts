import { directions } from './types'
import { OBJECT_TYPES, UNIT_TYPES } from './config'
import { unloadCargo } from './economy'
import { checkVictory, statisticsFor } from './match'
import { areEnemies } from './diplomacy'
import { approachPoint, canPlace, canTravel, findRoute, searchRoute } from './navigation'
import type { AttackCommand, DeliverCommand, GatherCommand, Point, StaticObject, Unit, UnitCommand } from './types'
import type { GameState } from '../store/game'

export function enqueue(state: GameState, id: number, command: UnitCommand, append: boolean) {
  if (append && state.commands[id]?.length) {
    // К началу следующего приказа юнит будет в другой точке.
    delete command.route
    if ('destination' in command) delete command.destination
    state.commands[id]!.push(command)
  } else state.commands[id] = [command]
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

function face(unit: Unit, point: Point) {
  const dx = point.x - unit.position.x
  const dy = point.y - unit.position.y
  if (!dx && !dy) return
  const sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4))
  unit.direction = directions[(sector + 8) % 8]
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
  face(unit, next)
  unit.position = { ...next }
  if (distance <= step) command.route.shift()
  return !command.route.length
}

type TargetCommand = AttackCommand | DeliverCommand | GatherCommand

export function planApproach(state: GameState, unit: Unit, target: StaticObject, range = 5) {
  const goal = approachPoint(unit, target, range)
  if (goal(unit.position) === unit.position) return {}
  const route = searchRoute(state, unit, goal)
  if (route) return { route, destination: route[route.length - 1] }
}

function approachTarget(state: GameState, unit: Unit, command: TargetCommand, target: StaticObject, seconds: number, range = 5) {
  const mover = UNIT_TYPES[unit.type]
  const goal = approachPoint(unit, target, range)
  const inReach = (point: Point) => goal(point) === point
  if (inReach(unit.position)) {
    delete command.destination
    delete command.route
    return 'arrived'
  }
  if (!command.destination || !inReach(command.destination) ||
      !canPlace(state, command.destination, mover, mover.terrain, unit.id)) {
    const path = planApproach(state, unit, target, range)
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
  face(unit, target.position)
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

function deliver(state: GameState, unit: Unit, command: DeliverCommand, warehouse: StaticObject | undefined, seconds: number) {
  if (unit.type !== 'worker' || !unit.cargo) return true
  if (warehouse?.type !== 'warehouse' || warehouse.groupId !== unit.groupId || !warehouse.health) return true
  const result = approachTarget(state, unit, command, warehouse, seconds, 5)
  if (result === 'arrived') {
    unloadCargo(state, unit, warehouse)
    checkVictory(state)
  }
  return result !== 'moving'
}

const cargoAmount = (unit: Unit) => Object.values(unit.cargo ?? {}).reduce((sum, amount) => sum + (amount ?? 0), 0)

function returnCargo(state: GameState, unit: Unit, command: GatherCommand, targets: Map<number, StaticObject>, seconds: number) {
  let warehouse = command.warehouseId === undefined ? undefined : targets.get(command.warehouseId)
  if (!warehouse?.health) {
    const distance = (object: StaticObject) => Math.hypot(object.position.x - unit.position.x, object.position.y - unit.position.y)
    const warehouses = state.objects.filter(object => object.type === 'warehouse' && object.groupId === unit.groupId)
    warehouses.sort((a, b) => distance(a) - distance(b))
    for (const candidate of warehouses) {
      const path = planApproach(state, unit, candidate)
      if (!path) continue
      warehouse = candidate
      command.warehouseId = candidate.id
      Object.assign(command, path)
      break
    }
    if (!warehouse?.health) return false
  }
  const result = approachTarget(state, unit, command, warehouse, seconds)
  if (result === 'moving') return false
  delete command.warehouseId
  if (result === 'blocked') return false
  unloadCargo(state, unit, warehouse)
  checkVictory(state)
  command.phase = 'source'
  return true
}

function gather(state: GameState, unit: Unit, command: GatherCommand, targets: Map<number, StaticObject>, seconds: number): boolean {
  const source = targets.get(command.targetId)
  if (unit.type !== 'worker') return true
  const capacity = unit.cargoCapacity ?? 10
  const cargo = cargoAmount(unit)
  if (!source?.stock || cargo >= capacity) command.phase = 'warehouse'
  if (command.phase === 'warehouse') {
    if (!cargo) return true
    return returnCargo(state, unit, command, targets, seconds) && !source?.stock
  }

  if (!source?.stock) return true
  const resource = OBJECT_TYPES[source.type]?.resource
  if (!resource) return true
  if (command.phase !== 'harvest') {
    command.phase = 'source'
    if (approachTarget(state, unit, command, source, seconds) === 'arrived') command.phase = 'harvest'
    return false
  }
  command.progress = (command.progress ?? 0) + seconds
  const amount = Math.min(Math.floor(command.progress), source.stock, capacity - cargo)
  if (!amount) return false
  command.progress -= amount
  source.stock -= amount
  unit.cargo ??= {}
  unit.cargo[resource] = (unit.cargo[resource] ?? 0) + amount
  if (!source.stock) state.objects = state.objects.filter(object => object.id !== source.id)
  if (!source.stock || cargo + amount >= capacity) command.phase = 'warehouse'
  return false
}

function executeCommand(state: GameState, unit: Unit, command: UnitCommand, targets: Map<number, StaticObject>, seconds: number) {
  switch (command.type) {
    case 'move': return walk(state, unit, command, command.target, seconds)
    case 'gather': return gather(state, unit, command, targets, seconds)
    case 'deliver': return deliver(state, unit, command, targets.get(command.warehouseId), seconds)
    case 'attack': return attack(state, unit, command, targets.get(command.targetId), seconds)
  }
}

export function advanceFrame(state: GameState, seconds: number) {
  if (state.status !== 'running') return false
  let visibilityChanged = false
  const { width, height, cell } = state.map
  const col = (p: Point) => Math.floor((p.x + width / 2) / cell)
  const row = (p: Point) => Math.floor((p.y + height / 2) / cell)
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
    const before = unit.position
    const target = command.type === 'attack' ? targets.get(command.targetId) : undefined
    const health = target?.health
    const finished = executeCommand(state, unit, command, targets, seconds)
    if (col(before) !== col(unit.position) || row(before) !== row(unit.position) || target?.health !== health) {
      visibilityChanged = true
    }
    const queue = state.commands[unit.id]
    if (finished && queue?.[0] === command) {
      queue.shift()
      if (!queue.length) delete state.commands[unit.id]
    }
    if (state.status !== 'running') break
  }
  return visibilityChanged
}
