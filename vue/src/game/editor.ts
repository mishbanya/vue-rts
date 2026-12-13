import { OBJECT_TYPES, UNIT_TYPES } from './config'
import { canPlace } from './navigation'
import { buildingPlacement } from './placement'
import { nextEntityId, type Scenario } from './scenario'
import type { Point } from './types'

export function editCell(scenario: Scenario, point: Point, tool: string, owner: number, stock: number) {
  const { map, objects, units } = scenario
  const col = Math.floor((point.x + map.width / 2) / map.cell)
  const row = Math.floor((point.y + map.height / 2) / map.cell)
  if (map.terrain[row]?.[col] === undefined) return
  const center = {
    x: (col + 0.5) * map.cell - map.width / 2,
    y: (row + 0.5) * map.cell - map.height / 2,
  }
  if (tool === 'erase' || tool === 'land' || tool === 'water') {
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
    if (!erase) map.terrain[row][col] = tool
    return
  }
  const id = nextEntityId(scenario)
  const unit = UNIT_TYPES[tool]
  if (unit) {
    if (!canPlace(scenario, center, unit, unit.terrain)) return 'Здесь нельзя поставить персонажа.'
    units.push({ id, type: tool, position: center, groupId: owner, health: unit.maxHealth })
    return
  }
  const { size, position, valid } = buildingPlacement(scenario, tool, point)
  if (!valid) return 'Объект не помещается на свободной суше.'
  if (size.resource && (!Number.isSafeInteger(stock) || stock < 1)) return 'Задайте целый положительный запас.'
  objects.push({
    id, type: tool, position,
    ...(size.maxHealth && { groupId: owner, health: size.maxHealth }),
    ...(size.resource && { stock }),
  })
}
