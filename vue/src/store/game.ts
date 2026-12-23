import { areEnemies, allianceDecision, nationStrengths, setRelation } from '@/game/diplomacy'
import type { Commit } from 'vuex'
import { buildingPlacement, findSpawnPoint } from '@/game/placement'
import { advanceFrame, enqueue, removeEntity } from '@/game/simulation'
import { loadMatch, saveMatch } from '@/game/saves'
import { statisticsRows, type NationStatistics } from '@/game/statistics'
import { OBJECT_TYPES, UNIT_TYPES } from '@/game/config'
import { nextEntityId, standardScenario, type Scenario } from '@/game/scenario'
import { clampToMap } from '@/game/coords'
import { findTargetPoints } from '@/game/navigation'
import type {UnitCommand, MoveCommand, Point} from '@/game/types'

interface BuildPlan {
  type: string
  groupId: number
}

function firstNationId(scenario: Pick<Scenario, 'nations' | 'playerId'>) {
  return scenario.nations.some(nation => nation.id === scenario.playerId)
    ? scenario.playerId
    : scenario.nations[0]?.id ?? scenario.playerId
}

function turnOrder(state: Pick<Scenario, 'nations' | 'playerId'>) {
  const ids = state.nations.map(nation => nation.id)
  const start = ids.indexOf(firstNationId(state))
  return start <= 0 ? ids : [...ids.slice(start), ...ids.slice(0, start)]
}

function markUsed(ids: number[], id: number) {
  if (!ids.includes(id)) ids.push(id)
}

function initialState(scenario: Scenario = standardScenario) {
  return {
    ...JSON.parse(JSON.stringify(scenario)) as Scenario,
    activeNationId: firstNationId(scenario),
    usedUnitIds: [] as number[],
    usedBuildingIds: [] as number[],
    relations: Object.fromEntries(scenario.nations.map(nation => [nation.id,
      Object.fromEntries(scenario.nations.filter(other => other.id !== nation.id).map(other => [other.id, 'enemy' as 'enemy' | 'ally'])),
    ])),
    visibility: {} as Record<number, { explored: number[]; visible: number[] }>,
    statistics: {} as Partial<Record<number, NationStatistics>>,
    status: 'running' as 'running' | 'paused' | 'finished',
    winnerId: null as number | null,
    commands: {} as Partial<Record<number, UnitCommand[]>>,
    selectedId: null as number | null,
    selectedIds: [] as number[],
    nextId: nextEntityId(scenario),
    buildPlan: null as BuildPlan | null,
  }
}

export type GameState = ReturnType<typeof initialState>

const selectedUnits = (state: GameState) =>
  state.units.filter(unit => unit.groupId === state.activeNationId && state.selectedIds.includes(unit.id))

const selectedUnit = (state: GameState) =>
  state.units.find(unit => unit.id === state.selectedId) ?? selectedUnits(state)[0]

const commitAction = (mutation: string) => ({ commit }: { commit: Commit }, payload?: unknown) =>
  commit(mutation, payload)

export default {
  namespaced: true,
  state: initialState,
  getters: {
    group: (state: GameState) => (id?: number) => state.nations.find(nation => nation.id === id),
    activeNation: (state: GameState) => state.nations.find(nation => nation.id === state.activeNationId),
    turnOrder,
    nationStrengths,
    statisticsRows,
    unitActionUsed: (state: GameState) => (id: number) => state.usedUnitIds.includes(id),
    buildingActionUsed: (state: GameState) => (id: number) => state.usedBuildingIds.includes(id),
    selectedUnit,
    selectedUnits,
    selectedCommand(state: GameState) {
      return state.selectedId === null ? undefined : state.commands[state.selectedId]?.[0]
    },
    selectedCommands(state: GameState) {
      return state.selectedIds
        .map(id => state.commands[id]?.[0])
        .filter((command): command is MoveCommand => command?.type === 'move')
    },
    selected(state: GameState) {
      return selectedUnit(state) ?? state.objects.find(object => object.id === state.selectedId)
    },
  },
  actions: {
    saveMatch({ state }: { state: GameState }, slot: number) {
      saveMatch(slot, state)
    },
    loadMatch({ commit }: { commit: Commit }, slot: number) {
      commit('RESTORE_MATCH', loadMatch(slot))
    },
    reset: commitAction('RESET'),
    startScenario: commitAction('RESET'),
    declareRivalry: commitAction('DECLARE_RIVALRY'),
    proposeAlliance({ state, commit }: { state: GameState; commit: Commit }, id: number) {
      if (state.status !== 'running' || !areEnemies(state, state.activeNationId, id)) return
      const decision = allianceDecision(state, id)
      if (decision !== 'refused') commit('FORM_ALLIANCE', id)
      return decision
    },
    endTurn: commitAction('END_TURN'),
    select: commitAction('SELECT'),
    moveTo: commitAction('MOVE_TO'),
    moveSelected: commitAction('MOVE_SELECTED'),
    destroySelectedUnit: commitAction('DESTROY_SELECTED_UNIT'),
    spawnUnit: commitAction('SPAWN_UNIT'),
    startBuilding: commitAction('START_BUILDING'),
    placeBuilding: commitAction('PLACE_BUILDING'),
    attackSelected: commitAction('ATTACK_SELECTED'),
    deliverSelected: commitAction('DELIVER_SELECTED'),
    advanceFrame: commitAction('ADVANCE_FRAME'),
  },
  mutations: {
    RESTORE_MATCH(state: GameState, saved: GameState) {
      Object.assign(state, saved)
      state.statistics = saved.statistics ?? {}
      if (!state.nations.some(nation => nation.id === state.activeNationId)) {
        state.activeNationId = firstNationId(state)
      }
      state.usedUnitIds = Array.isArray(state.usedUnitIds)
        ? [...new Set(state.usedUnitIds.filter(id => state.units.some(unit => unit.id === id)))]
        : []
      state.usedBuildingIds = Array.isArray(state.usedBuildingIds)
        ? [...new Set(state.usedBuildingIds.filter(id => state.objects.some(object => object.id === id)))]
        : []
      state.selectedIds = state.selectedIds.filter(id => state.units.some(unit => unit.id === id && unit.groupId === state.activeNationId))
      if (state.buildPlan?.groupId !== state.activeNationId) state.buildPlan = null
    },
    RESET(state: GameState, scenario?: Scenario) {
      Object.assign(state, initialState(scenario))
    },
    DECLARE_RIVALRY(state: GameState, id: number) {
      if (state.status === 'running') setRelation(state, id, 'enemy')
    },
    FORM_ALLIANCE(state: GameState, id: number) {
      setRelation(state, id, 'ally')
    },
    END_TURN(state: GameState) {
      const order = turnOrder(state)
      if (!order.length) return
      const nextNationId = order[(order.indexOf(state.activeNationId) + 1) % order.length]
      state.activeNationId = nextNationId
      state.selectedId = null
      state.selectedIds = []
      state.buildPlan = null
      state.usedUnitIds = state.usedUnitIds.filter(id =>
        state.units.some(unit => unit.id === id && unit.groupId !== nextNationId),
      )
      state.usedBuildingIds = state.usedBuildingIds.filter(id =>
        state.objects.some(object => object.id === id && object.groupId !== nextNationId),
      )
    },

    SELECT(state: GameState, payload: number | null | { id: number | null; append?: boolean }) {
      const id = typeof payload === 'object' && payload !== null ? payload.id : payload
      const append = typeof payload === 'object' && payload !== null ? Boolean(payload.append) : false
      state.buildPlan = null

      if (id === null) {
        state.selectedId = null
        state.selectedIds = []
        return
      }

      const unit = state.units.find(item => item.id === id)
      if (unit?.groupId === state.activeNationId) {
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
    MOVE_TO(state: GameState, { unitId, target, append = false }: { unitId: number; target: Point; append?: boolean }) {
      const unit = state.units.find(unit => unit.id === unitId)
      if (unit?.groupId === state.activeNationId) {
        const command: MoveCommand = { type: 'move', target: clampToMap(target, state.map) }
        enqueue(state, unitId, command, append)
        markUsed(state.usedUnitIds, unitId)
      }
    },
    MOVE_SELECTED(state: GameState, { target, append = false }: { target: Point; append?: boolean }) {
      const units = selectedUnits(state)
      const targets = findTargetPoints(state, units, clampToMap(target, state.map))
      for (const unit of units) {
        const unitTarget = targets.get(unit.id)
        if (!unitTarget) continue
        const command: MoveCommand = { type: 'move', target: unitTarget }
        enqueue(state, unit.id, command, append)
        markUsed(state.usedUnitIds, unit.id)
      }
    },
    DESTROY_SELECTED_UNIT(state:GameState) {
      for (const unit of selectedUnits(state)) removeEntity(state, unit.id)
    },
    SPAWN_UNIT(state: GameState, type: string) {
      const building = state.objects.find(object => object.id === state.selectedId)

      if (!building || building.groupId !== state.activeNationId) return
      if (!OBJECT_TYPES[building.type].spawnTypes?.includes(type)) return

      const unitType = UNIT_TYPES[type]
      const position = findSpawnPoint(state, building, UNIT_TYPES[type])

      if (!position) {
        return
      }

      state.units.push({
        id: state.nextId++,
        type,
        position,
        groupId: building.groupId,
        health: unitType.maxHealth,
      })
      markUsed(state.usedBuildingIds, building.id)
    },
    START_BUILDING(state: GameState, plan: BuildPlan) {
      if (!OBJECT_TYPES[plan.type]?.spawnTypes)
        return

      if (plan.groupId !== state.activeNationId)
        return

      state.selectedId = null
      state.selectedIds = []
      state.buildPlan = plan
    },

    PLACE_BUILDING(state: GameState, point: Point) {
      const plan = state.buildPlan
      if (!plan || plan.groupId !== state.activeNationId)
        return

      const { position, size, valid } = buildingPlacement(state, plan.type, point)
      if (!valid) return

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
    DELIVER_SELECTED(state: GameState, { warehouseId, append = false }: { warehouseId: number; append?: boolean }) {
      const warehouse = state.objects.find(object => object.id === warehouseId)
      if (state.status !== 'running' || warehouse?.type !== 'warehouse' || warehouse.groupId !== state.activeNationId) return
      for (const unit of selectedUnits(state)) {
        if (unit.type !== 'worker' || !unit.cargo) continue
        enqueue(state, unit.id, { type: 'deliver', warehouseId }, append)
        markUsed(state.usedUnitIds, unit.id)
      }
    },
    ATTACK_SELECTED(state: GameState, { targetId, append = false }: { targetId: number; append?: boolean }) {
      const target = state.units.find(unit => unit.id === targetId) ?? state.objects.find(object => object.id === targetId)
      if (target?.health === undefined || !areEnemies(state, state.activeNationId, target.groupId)) return
      for (const unit of selectedUnits(state)) {
        enqueue(state, unit.id, { type: 'attack', targetId }, append)
        markUsed(state.usedUnitIds, unit.id)
      }
    },
    ADVANCE_FRAME(state: GameState, seconds: number) {
      if (state.status === 'running') advanceFrame(state, seconds)
    },
  },
}
