import { DEFAULT_NATIONS, MAP, START_OBJECTS, START_UNITS } from './config'
import type { Balance, Nation, Resource, StaticObject, Terrain, Unit } from './types'

export const resources: Record<Resource, string> = { wood: 'Древесина', stone: 'Камень', ore: 'Руда', gold: 'Золото' }
export const resourceKeys = Object.keys(resources) as Resource[]
export const victoryModes = { elimination: 'Уничтожение', destruction: 'Разрушение', economy: 'Экономика' }
export const emptyBalance = (): Balance => ({ wood: 0, stone: 0, ore: 0, gold: 0 })

export interface Scenario {
  id: string
  name: string
  map: { width: number; height: number; cell: number; terrain: Terrain[][] }
  nations: Nation[]
  playerId: number
  balances: Record<number, Balance>
  victory: { mode: keyof typeof victoryModes; gold: number }
  objects: StaticObject[]
  units: Unit[]
}

export function createScenario(id: string, side: number): Scenario {
  if (!Number.isSafeInteger(side) || side < 1 || side > 128) throw new Error('Размер карты должен быть от 1 до 128 клеток.')
  return {
    id, name: 'Новый сценарий',
    map: {
      width: side * MAP.cell, height: side * MAP.cell, cell: MAP.cell,
      terrain: Array.from({ length: side }, () => Array<Terrain>(side).fill('land')),
    },
    nations: structuredClone(DEFAULT_NATIONS),
    playerId: DEFAULT_NATIONS[0].id,
    balances: Object.fromEntries(DEFAULT_NATIONS.map(group => [group.id, emptyBalance()])),
    victory: { mode: 'destruction', gold: 100 },
    objects: [], units: [],
  }
}

export const standardScenario = createScenario('three-nations', MAP.width / MAP.cell)
standardScenario.name = 'Три нации'
standardScenario.objects = START_OBJECTS
standardScenario.units = START_UNITS
for (const nation of standardScenario.nations) {
  standardScenario.balances[nation.id] = { wood: 240, stone: 140, ore: 80, gold: 60 }
}
for (const row of standardScenario.map.terrain.slice(25, 35)) row.fill('water', 43, 49)

export const economyScenario: Scenario = {
  ...standardScenario,
  id: 'gold-reserve',
  name: 'Золотой запас',
  victory: { mode: 'economy', gold: 100 },
}

export function nextEntityId({ objects, units }: Pick<Scenario, 'objects' | 'units'>) {
  return 1 + Math.max(objects.reduce((max, o) => Math.max(max, o.id), 0), units.reduce((max, u) => Math.max(max, u.id), 0))
}
