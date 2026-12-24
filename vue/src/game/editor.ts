import { OBJECT_TYPES, UNIT_TYPES } from './config'
import { canPlace } from './navigation'
import { buildingPlacement } from './placement'
import { nextEntityId, type Scenario } from './scenario'
import type { Point } from './types'

function cellAt({ map }: Scenario, point: Point) {
  const col = Math.floor((point.x + map.width / 2) / map.cell)
  const row = Math.floor((point.y + map.height / 2) / map.cell)
  const center = {
    x: (col + 0.5) * map.cell - map.width / 2,
    y: (row + 0.5) * map.cell - map.height / 2,
  }
  return { col, row, center }
}

export function editorPlacement(scenario: Scenario, point: Point, tool: string, stock: number) {
  const unit = UNIT_TYPES[tool]
  if (unit) {
    const { center } = cellAt(scenario, point)
    const valid = canPlace(scenario, center, unit, unit.terrain)
    return { position: center, size: unit, valid, error: valid ? '' : 'Здесь нельзя поставить персонажа.' }
  }
  if (!OBJECT_TYPES[tool]) return
  const placement = buildingPlacement(scenario, tool, point)
  let error = ''
  if (!placement.valid) error = 'Объект не помещается на свободной суше.'
  else if (placement.size.resource && (!Number.isSafeInteger(stock) || stock < 1)) error = 'Задайте целый положительный запас.'
  return { ...placement, valid: !error, error }
}

export function editCell(scenario: Scenario, point: Point, tool: string, owner: number, stock: number) {
  const { map, objects, units } = scenario
  const placement = editorPlacement(scenario, point, tool, stock)
  if (!placement) {
    const { col, row, center } = cellAt(scenario, point)
    if (map.terrain[row]?.[col] === undefined) return
    const erase = tool === 'erase'
    const at = erase ? point : center
    const span = erase ? 0 : map.cell
    for (const entity of [...objects, ...units]) {
      const size = OBJECT_TYPES[entity.type] ?? UNIT_TYPES[entity.type]
      if (Math.abs(at.x - entity.position.x) * 2 >= size.width + span ||
          Math.abs(at.y - entity.position.y) * 2 >= size.height + span) continue
      if (erase) {
        scenario.units = units.filter(unit => unit.id !== entity.id)
        scenario.objects = objects.filter(object => object.id !== entity.id)
        return
      }
      if ((UNIT_TYPES[entity.type]?.terrain ?? 'land') !== tool) return 'Сначала удалите объект с этой клетки.'
    }
    if (tool === 'land' || tool === 'water') map.terrain[row][col] = tool
    return
  }
  const { size, position, valid, error } = placement
  if (!valid) return error
  const id = nextEntityId(scenario)
  const unit = UNIT_TYPES[tool]
  if (unit) {
    units.push({ id, type: tool, position, groupId: owner, health: unit.maxHealth })
    return
  }
  objects.push({
    id, type: tool, position,
    ...(size.maxHealth && { groupId: owner, health: size.maxHealth }),
    ...(size.resource && { stock }),
  })
}
