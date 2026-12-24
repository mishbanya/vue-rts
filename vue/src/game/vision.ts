import { OBJECT_TYPES, UNIT_TYPES } from './config'
import { coveredCells } from './navigation'
import type { GameObject, StaticObject } from './types'
import type { GameState } from '../store/game'

export interface NationVision {
  explored: number[]
  visible: number[]
  knownBuildings: Record<number, StaticObject>
}

const cellId = (state: GameState, x: number, y: number) => y * state.map.terrain[0].length + x

export function isVisible(state: GameState, nationId: number, entity: GameObject, visible?: ReadonlySet<number>): boolean {
  if (entity.groupId === nationId) return true
  const cells = coveredCells(state.map, entity)
  return visible ? cells.some(id => visible.has(id)) : cells.some(id => state.visibility[nationId]?.visible.includes(id))
}

function sightOffsets(radius: number) {
  const offsets = []
  for (let dy = -radius; dy <= radius; dy++) {
    const limit = Math.floor(Math.sqrt(radius * radius - dy * dy))
    for (let dx = -limit; dx <= limit; dx++) offsets.push({ dx, dy })
  }
  return offsets
}

const unitSight = sightOffsets(4)
const buildingSight = sightOffsets(3)

function reveal(state: GameState, entity: GameObject, visible: Set<number>) {
  const { width, height, cell, terrain } = state.map
  const col = Math.floor((entity.position.x + width / 2) / cell)
  const row = Math.floor((entity.position.y + height / 2) / cell)
  const offsets = UNIT_TYPES[entity.type] ? unitSight : buildingSight
  for (const { dx, dy } of offsets) {
    const x = col + dx, y = row + dy
    if (terrain[y]?.[x] !== undefined) visible.add(cellId(state, x, y))
  }
}

function rememberBuildings(state: GameState, nationId: number, visible: Set<number>, buildings: Map<number, StaticObject>) {
  const known = { ...state.visibility[nationId]?.knownBuildings }
  for (const object of buildings.values()) {
    if (object.groupId === nationId || !isVisible(state, nationId, object, visible)) continue
    known[object.id] = { ...object, position: { ...object.position } }
  }
  for (const object of Object.values(known)) {
    if (!buildings.has(object.id) && isVisible(state, nationId, object, visible)) delete known[object.id]
  }
  return known
}

export function refreshVisibility(state: GameState) {
  const sight = new Map(state.nations.map(nation => [nation.id, new Set<number>()]))
  const buildings = new Map<number, StaticObject>()
  for (const entity of [...state.units, ...state.objects]) {
    if (entity.groupId === undefined) continue
    const visible = sight.get(entity.groupId)
    if (visible) reveal(state, entity, visible)
    if (OBJECT_TYPES[entity.type]) buildings.set(entity.id, entity)
  }
  for (const [id, visible] of sight) {
    const explored = new Set(state.visibility[id]?.explored)
    for (const cell of visible) explored.add(cell)
    state.visibility[id] = {
      explored: [...explored], visible: [...visible],
      knownBuildings: rememberBuildings(state, id, visible, buildings),
    }
  }
}

// Объединяем соседние клетки с одинаковым туманом в одну полосу в пределах строки.
export function fogStrips(map: GameState['map'], vision?: NationVision) {
  const cols = map.terrain[0]?.length ?? 0
  const cells = new Uint8Array(cols * map.terrain.length)
  for (const id of vision?.explored ?? []) cells[id] = 1
  for (const id of vision?.visible ?? []) cells[id] = 2
  const strips = []
  let start = 0
  for (let end = 1; end <= cells.length; end++) {
    if (end % cols && cells[start] === cells[end]) continue
    if (cells[start] !== 2) {
      strips.push({
        key: start, explored: cells[start] === 1,
        x: start % cols * map.cell - map.width / 2,
        y: Math.floor(start / cols) * map.cell - map.height / 2,
        width: (end - start) * map.cell,
      })
    }
    start = end
  }
  return strips
}
