import { OBJECT_TYPES } from './config'
import { canPlace, type NavigationState } from './navigation'
import type { Point, StaticObject, UnitType } from './types'

// В старых картах центры домов 100×70 и замков 200×160 не совпадали с новой сеткой.
export function alignBuildingBases<T extends NavigationState>(state: T): T {
  const { width, height, cell } = state.map
  for (const object of state.objects) {
    if (object.type !== 'house' && object.type !== 'castle') continue
    const size = OBJECT_TYPES[object.type]
    const left = (width - size.width) / 2
    const top = (height - size.height) / 2
    object.position.x = Math.round((object.position.x + left) / cell) * cell - left
    object.position.y = Math.round((object.position.y + top) / cell) * cell - top
  }
  return state
}

function* perimeter(cols: number, rows: number) {
  for (let col = -1; col <= cols; col++) {
    yield { col, row: -1 }
    yield { col, row: rows }
  }
  for (let row = 0; row < rows; row++) {
    yield { col: -1, row }
    yield { col: cols, row }
  }
}

export function buildingPlacement(state: NavigationState, type: string, point: Point) {
  const size = OBJECT_TYPES[type]
  const { width, height, cell } = state.map
  const position = {
    x: Math.floor((point.x + width / 2) / cell) * cell - width / 2 + size.width / 2,
    y: Math.floor((point.y + height / 2) / cell) * cell - height / 2 + size.height / 2,
  }
  return { position, size, valid: canPlace(state, position, size, 'land') }
}

export function findSpawnPoint(state: NavigationState, building: StaticObject, unitType: UnitType) {
  const { cell } = state.map
  const size = OBJECT_TYPES[building.type]
  const left = building.position.x - size.width / 2
  const top = building.position.y - size.height / 2
  const cols = Math.ceil(size.width / cell)
  const rows = Math.ceil(size.height / cell)
  for (const { col, row } of perimeter(cols, rows)) {
    const position = {
      x: col === cols ? left + size.width + cell / 2 : left + (col + 0.5) * cell,
      y: row === rows ? top + size.height + cell / 2 : top + (row + 0.5) * cell,
    }
    if (canPlace(state, position, unitType, unitType.terrain)) return position
  }
}
