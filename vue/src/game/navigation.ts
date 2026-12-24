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
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  const steps = Math.max(1, Math.ceil(length / (state.map.cell / 5)))
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    if (!canPlace(state, { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }, type, type.terrain, unit.id)) return false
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

export function findRoute(state: NavigationState, unit: Unit, target: Point): Point[] | null {
  const type = UNIT_TYPES[unit.type]
  if (!canPlace(state, target, type, type.terrain, unit.id)) return null
  if (canTravel(state, unit.position, target, unit)) return [target]
  const { width, height, cell } = state.map
  const cols = width / cell, rows = height / cell, start = cols * rows, end = start + 1
  const point = (index: number): Point => index === start ? unit.position : index === end ? target : {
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
    if (current === end) {
      const route: Point[] = []
      for (let at = end; at !== start; at = previous.get(at)!) route.push(point(at))
      return route.reverse()
    }
    closed.add(current)
    const center = point(current)
    const col = Math.floor((center.x + width / 2) / cell)
    const row = Math.floor((center.y + height / 2) / cell)
    const neighbors = [...nearbyCells(col, row, current === start ? 2 : 1, cols, rows)]
    if (Math.abs(center.x - target.x) <= 2 * cell && Math.abs(center.y - target.y) <= 2 * cell) neighbors.push(end)
    for (const neighbor of neighbors) {
      if (closed.has(neighbor)) continue
      const nextPoint = point(neighbor)
      if (!canTravel(state, center, nextPoint, unit)) continue
      const next = costs.get(current)! + Math.hypot(nextPoint.x - center.x, nextPoint.y - center.y)
      if (next >= (costs.get(neighbor) ?? Infinity)) continue
      costs.set(neighbor, next)
      previous.set(neighbor, current)
      open.push(neighbor, next + Math.hypot(nextPoint.x - target.x, nextPoint.y - target.y))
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
