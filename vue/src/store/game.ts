import {MAP, OBJECT_TYPES, START_OBJECTS, START_UNITS, UNIT_TYPES, getGroup} from '@/game/config'
import { clampToMap } from '@/game/coords'
import { canPlace, canTravel, findRoute, findTargetPoints } from '@/game/navigation'
import type {GameObject, MoveCommand, ObjectType, Point, StaticObject, Terrain, Unit, UnitType} from '@/game/types'

interface BuildPlan {
  type: string
  groupId: number
}

function initialState() {
  return {
    map: {
      ...MAP,
      terrain: Array.from({ length: MAP.height / MAP.cell }, (_, row) =>
          Array.from({ length: MAP.width / MAP.cell }, (_, col): Terrain =>
              col >= 43 && col <= 48 && row >= 15 && row <= 24 ? 'water' : 'land')),
    },
    objects: structuredClone(START_OBJECTS),
    units: structuredClone(START_UNITS),
    commands: {} as Partial<Record<number, MoveCommand[]>>,
    selectedId: null as number | null,
    selectedIds: [] as number[],
    nextId: Math.max(...[...START_OBJECTS, ...START_UNITS].map(object => object.id)) + 1,
    buildPlan: null as BuildPlan | null,
  }
}

export type GameState = ReturnType<typeof initialState>

function findSpawnPoint(state: GameState, building: StaticObject, unitType: UnitType) {
  const { cell } = state.map
  const size = OBJECT_TYPES[building.type]
  const left = building.position.x - size.width / 2
  const top = building.position.y - size.height / 2
  const cols = Math.ceil(size.width / cell)
  const rows = Math.ceil(size.height / cell)
  for (let row = -1; row <= rows; row++) {
    for (let col = -1; col <= cols; col++) {
      if (row >= 0 && row < rows && col >= 0 && col < cols) continue

      const position = {
        x: col === cols ? left + size.width + cell / 2 : left + (col + 0.5) * cell,
        y: row === rows ? top + size.height + cell / 2 : top + (row + 0.5) * cell,
      }

      if (canPlace(state, position, unitType, unitType.terrain)) {
        return position
      }
    }
  }
}

function createUnit(unit: Unit): Unit {
  return {
    ...unit,
    position: { ...unit.position },
  }
}

const selectedUnits = (state: GameState) =>
  state.units.filter(unit => state.selectedIds.includes(unit.id))

const selectedUnit = (state: GameState) =>
  state.units.find(unit => unit.id === state.selectedId) ?? selectedUnits(state)[0]

const stationaryState = (state: GameState, unitId: number) => ({
  ...state,
  units: state.units.filter(item => item.id === unitId || !state.commands[item.id]?.length),
})

export default {
  namespaced: true,
  state: initialState,
  getters: {
    selectedUnit,
    selectedUnits,
    selectedCommand(state: GameState) {
      return state.selectedId === null ? undefined : state.commands[state.selectedId]?.[0]
    },
    selectedCommands(state: GameState) {
      return state.selectedIds
        .map(id => state.commands[id]?.[0])
        .filter((command): command is MoveCommand => Boolean(command))
    },
    selected(state: GameState) {
      return selectedUnit(state) ?? state.objects.find(object => object.id === state.selectedId)
    },
  },
  mutations: {
    reset(state: GameState) {
      Object.assign(state, initialState())
    },

    select(state: GameState, payload: number | null | { id: number | null; append?: boolean }) {
      const id = typeof payload === 'object' && payload !== null ? payload.id : payload
      const append = typeof payload === 'object' && payload !== null ? Boolean(payload.append) : false
      state.buildPlan = null

      if (id === null) {
        state.selectedId = null
        state.selectedIds = []
        return
      }

      const unit = state.units.find(item => item.id === id)
      if (unit) {
        if (append) {
          if (!state.selectedIds.includes(id)) {
            state.selectedIds.push(id)
          }
          state.selectedId = id
        } else {
          state.selectedId = id
          state.selectedIds = [id]
        }
        return
      }

      if (!append) {
        state.selectedId = id
        state.selectedIds = []
      }
    },
    moveTo(state: GameState, { unitId, target, append = false }: { unitId: number; target: Point; append?: boolean }) {
      const unit = state.units.find(unit => unit.id === unitId)
      if (unit) {
        const command: MoveCommand = { type: 'move', target: clampToMap(target, state.map) }
        state.commands[unitId] = append ? [...(state.commands[unitId] ?? []), command] : [command]
      }
    },
    moveSelected(state: GameState, { target, append = false }: { target: Point; append?: boolean }) {
      const ids = state.selectedIds.length
        ? state.selectedIds
        : state.selectedId !== null
          ? [state.selectedId]
          : []
      const units = state.units.filter(unit => ids.includes(unit.id))
      const targets = findTargetPoints(state, units, clampToMap(target, state.map))
      for (const unit of units) {
        const unitTarget = targets.get(unit.id)
        if (!unitTarget) continue
        const command: MoveCommand = { type: 'move', target: unitTarget }
        state.commands[unit.id] = append ? [...(state.commands[unit.id] ?? []), command] : [command]
      }
    },
    destroySelectedUnit(state:GameState) {
      const ids = state.selectedIds.length
        ? [...state.selectedIds]
        : state.selectedId !== null
          ? [state.selectedId]
          : []
      if (!ids.length) return
      state.units = state.units.filter(unit => !ids.includes(unit.id))
      for (const id of ids) {
        delete state.commands[id]
      }
      state.selectedId = null
      state.selectedIds = []
    },
    spawnUnit(state: GameState, type: string) {
      const building = state.objects.find(object => object.id === state.selectedId)

      if (!building || building.groupId === undefined) return
      if (!OBJECT_TYPES[building.type].spawnTypes?.includes(type)) return

      const unitType = UNIT_TYPES[type]
      const position = findSpawnPoint(state, building, UNIT_TYPES[type])

      if (!position) {
        return
      }

      state.units.push(createUnit({
        id: state.nextId++,
        type,
        position,
        groupId: building.groupId,
        health: unitType.maxHealth,
      }))
    },
    startBuilding(state: GameState, plan: BuildPlan) {
      if (!OBJECT_TYPES[plan.type]?.spawnTypes)
        return

      if (!getGroup(plan.groupId))
        return

      state.selectedId = null
      state.selectedIds = []
      state.buildPlan = plan
    },

    placeBuilding(state: GameState, point: Point) {
      const plan = state.buildPlan
      if (!plan)
        return

      const size = OBJECT_TYPES[plan.type]
      const { width, height, cell } = state.map
      const col = Math.floor((point.x + width / 2) / cell)
      const row = Math.floor((point.y + height / 2) / cell)
      const position = {
        x: col * cell - width / 2 + size.width / 2,
        y: row * cell - height / 2 + size.height / 2,
      }

      if (!canPlace(state, position, size, 'land'))
        return

      const building = {
        id: state.nextId++,
        type: plan.type,
        groupId: plan.groupId,
        health: size.maxHealth,
        position,
      }
      state.objects.push(building)
      state.selectedId = building.id
      state.selectedIds = []
      state.buildPlan = null
    },
    advanceFrame(state: GameState, secondsPassed: number) {
      for (const unit of state.units) {
        const queue = state.commands[unit.id]
        const command = queue?.[0]
        if (!command) continue
        if (!command.route) command.route = findRoute(state, unit, command.target) ?? []
        if (!command.route.length) {
          if (!findRoute(stationaryState(state, unit.id), unit, command.target)) delete state.commands[unit.id]
          else delete command.route
          continue
        }
        const waypoint = command.route[0]
        const dx = waypoint.x - unit.position.x
        const dy = waypoint.y - unit.position.y
        const distance = Math.hypot(dx, dy)
        const step = UNIT_TYPES[unit.type].speedPxPerSecond * secondsPassed
        const next = distance <= step || distance === 0 ? waypoint : {
          x: unit.position.x + dx / distance * step,
          y: unit.position.y + dy / distance * step,
        }
        if (!canTravel(state, unit.position, next, unit)) {
          const route = findRoute(state, unit, command.target)
          if (route) command.route = route
          else if (!findRoute(stationaryState(state, unit.id), unit, command.target)) delete state.commands[unit.id]
          continue
        }
        unit.position = { ...next }
        if (distance <= step || distance === 0) command.route.shift()
        if (!command.route.length) {
          queue!.shift()
          if (!queue!.length) delete state.commands[unit.id]
        }
      }
    },
  },
}
