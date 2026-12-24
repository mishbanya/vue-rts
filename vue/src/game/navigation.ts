import { Frontier } from './frontier'
import { OBJECT_TYPES, UNIT_TYPES } from './config'
import type { GameObject, ObjectType, Point, Terrain, Unit } from './types'

export interface NavigationState {
  map: { width: number; height: number; cell: number; terrain: Terrain[][] }
  objects: GameObject[]
  units: Unit[]
}

export function canPlace(state: NavigationState, position: Point, size: ObjectType, terrain: Terrain, ignoreId?: number): boolean {
  const { map } = state
  const left = position.x + map.width / 2 - size.width / 2
  const top = position.y + map.height / 2 - size.height / 2
  const right = left + size.width
  const bottom = top + size.height
  if (left < 0 || top < 0 || right > map.width || bottom > map.height) return false
  for (let row = Math.floor(top / map.cell); row < Math.ceil(bottom / map.cell); row++) {
    for (let col = Math.floor(left / map.cell); col < Math.ceil(right / map.cell); col++) {
      if (map.terrain[row]?.[col] !== terrain) return false
    }
  }
  const overlaps = (object: GameObject, otherSize: ObjectType) =>
    Math.abs(object.position.x - position.x) < (otherSize.width + size.width) / 2 &&
    Math.abs(object.position.y - position.y) < (otherSize.height + size.height) / 2
  return !state.objects.some(object => object.id !== ignoreId && overlaps(object, OBJECT_TYPES[object.type])) &&
    !state.units.some(unit => unit.id !== ignoreId && overlaps(unit, UNIT_TYPES[unit.type]))
}

export function canTravel(state: NavigationState, from: Point, to: Point, unit: Unit): boolean {
  const type = UNIT_TYPES[unit.type]
  return segmentClear(state.map.cell, from, to, point => canPlace(state, point, type, type.terrain, unit.id))
}

function segmentClear(cell: number, from: Point, to: Point, free: (point: Point) => boolean) {
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  const steps = Math.max(1, Math.ceil(length / (cell / 5)))
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    if (!free({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t })) return false
  }
  return true
}

function* nearbyCells(col: number, row: number, radius: number, cols: number, rows: number) {
  for (let y = Math.max(0, row - radius); y <= Math.min(rows - 1, row + radius); y++) {
    for (let x = Math.max(0, col - radius); x <= Math.min(cols - 1, col + radius); x++) {
      if (x !== col || y !== row) yield y * cols + x
    }
  }
}

export function coveredCells(map: NavigationState['map'], entity: GameObject, padding?: ObjectType) {
  const size = UNIT_TYPES[entity.type] ?? OBJECT_TYPES[entity.type]
  const dx = (size.width + (padding?.width ?? 0)) / 2
  const dy = (size.height + (padding?.height ?? 0)) / 2
  const x = entity.position.x + map.width / 2
  const y = entity.position.y + map.height / 2
  const cols = map.width / map.cell
  const firstCol = Math.max(0, Math.floor((x - dx) / map.cell))
  const endCol = Math.min(cols, Math.ceil((x + dx) / map.cell))
  const firstRow = Math.max(0, Math.floor((y - dy) / map.cell))
  const endRow = Math.min(map.terrain.length, Math.ceil((y + dy) / map.cell))
  const cells: number[] = []
  for (let row = firstRow; row < endRow; row++) {
    for (let col = firstCol; col < endCol; col++) cells.push(row * cols + col)
  }
  return cells
}

// В пределах одного поиска пути препятствия неподвижны. Расширяем их на половину
// размера юнита, чтобы для каждой точки проверять только её клетку.
function routeCollisionCheck({ map, objects, units }: NavigationState, unit: Unit) {
  const type = UNIT_TYPES[unit.type]
  const cols = map.width / map.cell
  const col = (x: number) => Math.floor((x + map.width / 2) / map.cell)
  const row = (y: number) => Math.floor((y + map.height / 2) / map.cell)
  const buckets = new Map<number, NavigationState>()
  const empty: NavigationState = { map, objects: [], units: [] }
  for (const entity of [...objects, ...units]) {
    if (entity.id === unit.id) continue
    for (const key of coveredCells(map, entity, type)) {
      const bucket = buckets.get(key) ?? { map, objects: [], units: [] }
      if (UNIT_TYPES[entity.type]) bucket.units.push(entity as Unit)
      else bucket.objects.push(entity)
      buckets.set(key, bucket)
    }
  }
  return (point: Point) => {
    const bucket = buckets.get(row(point.y) * cols + col(point.x)) ?? empty
    return canPlace(bucket, point, type, type.terrain)
  }
}

export function findRoute(state: NavigationState, unit: Unit, target: Point): Point[] | null {
  const type = UNIT_TYPES[unit.type]
  if (!canPlace(state, target, type, type.terrain, unit.id)) return null
  return searchRoute(state, unit, () => target)
}

// Ближайшая точка в радиусе удара от границ цели. Внутри радиуса идти не нужно.
export function approachPoint(unit: Unit, target: GameObject, range: number) {
  const actor = UNIT_TYPES[unit.type]
  const size = UNIT_TYPES[target.type] ?? OBJECT_TYPES[target.type]
  const gap = (delta: number, extent: number) => Math.sign(delta) * Math.max(0, Math.abs(delta) - extent)
  return (from: Point): Point => {
    const dx = gap(target.position.x - from.x, (actor.width + size.width) / 2)
    const dy = gap(target.position.y - from.y, (actor.height + size.height) / 2)
    const distance = Math.hypot(dx, dy)
    if (distance <= range + 1e-6) return from
    const fraction = 1 - range / distance
    return { x: from.x + dx * fraction, y: from.y + dy * fraction }
  }
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

// Один поиск A* до точки или до любой достижимой позиции вокруг цели.
export function searchRoute(state: NavigationState, unit: Unit, goal: (from: Point) => Point): Point[] | null {
  const direct = goal(unit.position)
  if (canTravel(state, unit.position, direct, unit)) return [direct]
  const free = routeCollisionCheck(state, unit)
  const { width, height, cell } = state.map
  const cols = width / cell, rows = height / cell, start = cols * rows
  const point = (index: number): Point => index === start ? unit.position : {
    x: (index % cols + 0.5) * cell - width / 2,
    y: (Math.floor(index / cols) + 0.5) * cell - height / 2,
  }
  const costs = new Map<number, number>([[start, 0]])
  const previous = new Map<number, number>()
  const open = new Frontier()
  open.push(start, 0)
  const closed = new Set<number>()
  while (open.length) {
    const current = open.pop()
    if (closed.has(current)) continue
    closed.add(current)
    const center = point(current)
    const target = goal(center)
    if (distance(center, target) <= 2 * cell && segmentClear(cell, center, target, free)) {
      const route = [target]
      for (let at = current; at !== start; at = previous.get(at)!) route.push(point(at))
      return route.reverse()
    }
    const col = Math.floor((center.x + width / 2) / cell)
    const row = Math.floor((center.y + height / 2) / cell)
    for (const neighbor of nearbyCells(col, row, current === start ? 2 : 1, cols, rows)) {
      if (closed.has(neighbor)) continue
      const nextPoint = point(neighbor)
      const next = costs.get(current)! + distance(center, nextPoint)
      if (next >= (costs.get(neighbor) ?? Infinity) || !segmentClear(cell, center, nextPoint, free)) continue
      costs.set(neighbor, next)
      previous.set(neighbor, current)
      open.push(neighbor, next + distance(nextPoint, goal(nextPoint)))
    }
  }
  return null
}

function* targetCandidates(state: NavigationState, target: Point) {
  const { width, height, cell } = state.map
  const cols = width / cell
  const rows = height / cell
  const col = Math.min(cols - 1, Math.max(0, Math.floor((target.x + width / 2) / cell)))
  const row = Math.min(rows - 1, Math.max(0, Math.floor((target.y + height / 2) / cell)))
  const distance = (point: Point) => Math.hypot(point.x - target.x, point.y - target.y)
  yield target
  for (let radius = 0; radius < Math.max(cols, rows); radius++) {
    const ring: Point[] = []
    const add = (x: number, y: number) => {
      if (x >= 0 && x < cols && y >= 0 && y < rows) {
        ring.push({ x: (x + 0.5) * cell - width / 2, y: (y + 0.5) * cell - height / 2 })
      }
    }
    for (let x = col - radius; x <= col + radius; x++) {
      add(x, row - radius)
      if (radius) add(x, row + radius)
    }
    for (let y = row - radius + 1; y < row + radius; y++) {
      add(col - radius, y)
      add(col + radius, y)
    }
    yield* ring.sort((a, b) => distance(a) - distance(b))
  }
}

export function findTargetPoints(state: NavigationState, units: Unit[], target: Point): Map<number, Point> {
  const reserved: Array<{ position: Point; size: ObjectType }> = []
  const result = new Map<number, Point>()
  const sortedUnits = [...units].sort((a, b) =>
    Math.hypot(a.position.x - target.x, a.position.y - target.y) -
    Math.hypot(b.position.x - target.x, b.position.y - target.y),
  )

  for (const unit of sortedUnits) {
    const size = UNIT_TYPES[unit.type]
    for (const candidate of targetCandidates(state, target)) {
      if (!canPlace(state, candidate, size, size.terrain, unit.id)) continue
      const occupied = reserved.some(item =>
        Math.abs(item.position.x - candidate.x) < (item.size.width + size.width) / 2 &&
        Math.abs(item.position.y - candidate.y) < (item.size.height + size.height) / 2,
      )
      if (!occupied) {
        reserved.push({ position: candidate, size })
        result.set(unit.id, candidate)
        break
      }
    }
  }

  return result
}
