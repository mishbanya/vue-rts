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
  const open = [start]
  const closed = new Set<number>()
  while (open.length) {
    open.sort((a, b) => costs.get(a)! + Math.hypot(target.x - point(a).x, target.y - point(a).y) -
      costs.get(b)! - Math.hypot(target.x - point(b).x, target.y - point(b).y))
    const current = open.shift()!
    if (current === end) {
      const route: Point[] = []
      for (let at = end; at !== start; at = previous.get(at)!) route.unshift(point(at))
      return route
    }
    closed.add(current)
    const center = point(current)
    const col = Math.floor((center.x + width / 2) / cell)
    const row = Math.floor((center.y + height / 2) / cell)
    const neighbors: number[] = [end]
    const radius = current === start ? 2 : 1
    for (let y = row - radius; y <= row + radius; y++) for (let x = col - radius; x <= col + radius; x++) {
      if ((x !== col || y !== row) && x >= 0 && x < cols && y >= 0 && y < rows) neighbors.push(y * cols + x)
    }
    for (const neighbor of neighbors) {
      if (closed.has(neighbor)) continue
      const nextPoint = point(neighbor)
      if (!canTravel(state, center, nextPoint, unit)) continue
      const next = costs.get(current)! + Math.hypot(nextPoint.x - center.x, nextPoint.y - center.y)
      if (next >= (costs.get(neighbor) ?? Infinity)) continue
      costs.set(neighbor, next)
      previous.set(neighbor, current)
      if (!open.includes(neighbor)) open.push(neighbor)
    }
  }
  return null
}

export function findTargetPoints(state: NavigationState, units: Unit[], target: Point): Map<number, Point> {
  const { width, height, cell } = state.map
  const cols = width / cell
  const rows = height / cell
  const candidates: Point[] = [target]

  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (dx === 0 && dy === 0) continue
      candidates.push({ x: target.x + dx * cell, y: target.y + dy * cell })
    }
  }

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      candidates.push({
        x: (col + 0.5) * cell - width / 2,
        y: (row + 0.5) * cell - height / 2,
      })
    }
  }

  candidates.sort((a, b) =>
    Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y),
  )

  const reserved: Array<{ position: Point; size: ObjectType }> = []
  const result = new Map<number, Point>()
  const sortedUnits = [...units].sort((a, b) =>
    Math.hypot(a.position.x - target.x, a.position.y - target.y) -
    Math.hypot(b.position.x - target.x, b.position.y - target.y),
  )

  for (const unit of sortedUnits) {
    const size = UNIT_TYPES[unit.type]
    const point = candidates.find(candidate =>
      canPlace(state, candidate, size, size.terrain, unit.id) &&
      !reserved.some(item =>
        Math.abs(item.position.x - candidate.x) < (item.size.width + size.width) / 2 &&
        Math.abs(item.position.y - candidate.y) < (item.size.height + size.height) / 2,
      ),
    )
    if (point) {
      reserved.push({ position: point, size })
      result.set(unit.id, point)
    }
  }

  return result
}
