import { OBJECT_TYPES, UNIT_TYPES } from './config'
import type { GameObject, StaticObject } from './types'
import type { GameState } from '../store/game'

export interface NationVision {
  explored: number[]
  visible: number[]
  knownBuildings: Record<number, StaticObject>
}

const cellId = (state: GameState, x: number, y: number) => y * state.map.terrain[0].length + x

function coveredCells(state: GameState, entity: GameObject): number[] {
  const type = UNIT_TYPES[entity.type] ?? OBJECT_TYPES[entity.type]
  const width = type?.width ?? state.map.cell
  const height = type?.height ?? state.map.cell
  const firstX = Math.floor((entity.position.x - width / 2 + state.map.width / 2) / state.map.cell)
  const lastX = Math.floor((entity.position.x + width / 2 + state.map.width / 2 - 0.001) / state.map.cell)
  const firstY = Math.floor((entity.position.y - height / 2 + state.map.height / 2) / state.map.cell)
  const lastY = Math.floor((entity.position.y + height / 2 + state.map.height / 2 - 0.001) / state.map.cell)
  const cells: number[] = []
  for (let y = firstY; y <= lastY; y++) for (let x = firstX; x <= lastX; x++) {
    if (state.map.terrain[y]?.[x] !== undefined) cells.push(cellId(state, x, y))
  }
  return cells
}

export function isVisible(state: GameState, nationId: number, entity: GameObject): boolean {
  if (entity.groupId === nationId) return true
  const visible = state.visibility[nationId]?.visible ?? []
  return coveredCells(state, entity).some(id => visible.includes(id))
}

export function refreshVisibility(state: GameState) {
  const cols = state.map.terrain[0]?.length ?? 0
  const rows = state.map.terrain.length
  if (!cols || !rows) return
  for (const nation of state.nations) {
    const previous = state.visibility[nation.id]
    const explored = new Set(previous?.explored ?? [])
    const visible = new Set<number>()
    const knownBuildings = { ...(previous?.knownBuildings ?? {}) }
    for (const entity of [...state.units, ...state.objects]) {
      if (entity.groupId !== nation.id) continue
      const radius = state.units.some(unit => unit.id === entity.id) ? 4 : 3
      const centerX = Math.floor((entity.position.x + state.map.width / 2) / state.map.cell)
      const centerY = Math.floor((entity.position.y + state.map.height / 2) / state.map.cell)
      for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
        const x = centerX + dx, y = centerY + dy
        if (x >= 0 && x < cols && y >= 0 && y < rows && dx * dx + dy * dy <= radius * radius) {
          const id = cellId(state, x, y)
          visible.add(id); explored.add(id)
        }
      }
    }
    for (const object of state.objects) {
      if (object.groupId === nation.id || !OBJECT_TYPES[object.type] || object.groupId === undefined) continue
      if (coveredCells(state, object).some(id => visible.has(id))) {
        knownBuildings[object.id] = { ...object, position: { ...object.position } }
      }
    }
    for (const [id, object] of Object.entries(knownBuildings)) {
      if (coveredCells(state, object).some(cell => visible.has(cell)) &&
          !state.objects.some(current => current.id === Number(id))) delete knownBuildings[Number(id)]
    }
    state.visibility[nation.id] = { explored: [...explored], visible: [...visible], knownBuildings }
  }
}
