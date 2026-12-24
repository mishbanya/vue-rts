import type { Commit } from 'vuex'
import { buildingPlacement } from '@/game/placement'
import { advanceFrame, enqueue, removeEntity } from '@/game/simulation'
import { loadMatch, saveMatch } from '@/game/saves'
import { OBJECT_TYPES, UNIT_TYPES } from '@/game/config'
import { buildingActionError, pay, quoteTrade, recruitment, shortage, type Trade } from '@/game/economy'
import { checkVictory } from '@/game/match'
import { areEnemies, allianceDecision, nationStrengths, setRelation } from '@/game/diplomacy'
import { statisticsRows, type NationStatistics } from '@/game/statistics'
import { nextEntityId, standardScenario, type Scenario } from '@/game/scenario'
import { clampToMap } from '@/game/coords'
import { findRoute, findTargetPoints } from '@/game/navigation'
import { isVisible, refreshVisibility, type NationVision } from '@/game/vision'
import type {GameObject, Unit, UnitCommand, MoveCommand, Point, StaticObject} from '@/game/types'

interface BuildPlan {
  type: string
  groupId: number
}

function firstNationId(scenario: Pick<Scenario, 'nations' | 'playerId'>) {
  return scenario.nations.some(nation => nation.id === scenario.playerId)
    ? scenario.playerId : scenario.nations[0]?.id ?? scenario.playerId
}

function turnOrder(state: Pick<Scenario, 'nations' | 'playerId'>) {
  const ids = state.nations.map(nation => nation.id)
  const start = ids.indexOf(firstNationId(state))
  return start <= 0 ? ids : [...ids.slice(start), ...ids.slice(0, start)]
}

function initialState(scenario: Scenario = standardScenario) {
  const state = {
    ...JSON.parse(JSON.stringify(scenario)) as Scenario,
    activeNationId: firstNationId(scenario),
    turnNumber: 1,
    usedBuildingIds: [] as number[],
    usedUnitIds: [] as number[],
    relations: Object.fromEntries(scenario.nations.map(nation => [nation.id,
      Object.fromEntries(scenario.nations.filter(other => other.id !== nation.id).map(other => [other.id, 'enemy' as 'enemy' | 'ally'])),
    ])),
    visibility: {} as Record<number, NationVision>,
    statistics: {} as Partial<Record<number, NationStatistics>>,
    status: 'running' as 'running' | 'paused' | 'finished',
    winnerId: null as number | null,
    commands: {} as Partial<Record<number, UnitCommand[]>>,
    selectedId: null as number | null,
    selectedIds: [] as number[],
    nextId: nextEntityId(scenario),
    buildPlan: null as BuildPlan | null,
  }
  refreshVisibility(state)
  checkVictory(state)
  return state
}

export type GameState = ReturnType<typeof initialState>

const selectedUnits = (state: GameState) =>
  state.units.filter(unit => unit.groupId === state.activeNationId && state.selectedIds.includes(unit.id))

const selectedUnit = (state: GameState) =>
  state.units.find(unit => unit.id === state.selectedId) ?? selectedUnits(state)[0]

function canReachObject(state: GameState, unit: Unit, object: GameObject): boolean {
  const actor = UNIT_TYPES[unit.type]
  const target = UNIT_TYPES[object.type] ?? OBJECT_TYPES[object.type]
  const dx = (actor.width + target.width) / 2 + 5
  const dy = (actor.height + target.height) / 2 + 5
  if (Math.abs(unit.position.x - object.position.x) <= dx &&
      Math.abs(unit.position.y - object.position.y) <= dy) return true
  return [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]
    .some(([x, y]) => Boolean(findRoute(state, unit, { x: object.position.x + x * dx, y: object.position.y + y * dy })))
}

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
    endTurn: commitAction('END_TURN'),
    declareRivalry: commitAction('DECLARE_RIVALRY'),
    proposeAlliance({ state, commit }: { state: GameState; commit: Commit }, id: number) {
      if (state.status !== 'running' || !areEnemies(state, state.activeNationId, id)) return
      const decision = allianceDecision(state, id)
      if (decision !== 'refused') commit('FORM_ALLIANCE', id)
      return decision
    },
    togglePause: commitAction('TOGGLE_PAUSE'),
    trade: commitAction('TRADE'),
    select: commitAction('SELECT'),
    moveTo: commitAction('MOVE_TO'),
    moveSelected: commitAction('MOVE_SELECTED'),
    deliverSelected: commitAction('DELIVER_SELECTED'),
    destroySelectedUnit: commitAction('DESTROY_SELECTED_UNIT'),
    spawnUnit: commitAction('SPAWN_UNIT'),
    startBuilding: commitAction('START_BUILDING'),
    placeBuilding: commitAction('PLACE_BUILDING'),
    attackSelected: commitAction('ATTACK_SELECTED'),
    gatherSelected: commitAction('GATHER_SELECTED'),
    advanceFrame: commitAction('ADVANCE_FRAME'),
  },
  mutations: {
    RESTORE_MATCH(state: GameState, saved: GameState) {
      // В слотах до появления ходов ещё нет номера хода и действий зданий.
      Object.assign(state, { turnNumber: 1, usedBuildingIds: [], usedUnitIds: [], visibility: {}, statistics: {} }, saved)
      state.activeNationId = state.nations.some(nation => nation.id === saved.activeNationId)
        ? saved.activeNationId : firstNationId(state)
      state.usedUnitIds = [...new Set((state.usedUnitIds ?? []).filter(id => state.units.some(unit => unit.id === id)))]
      state.usedBuildingIds = [...new Set((state.usedBuildingIds ?? []).filter(id => state.objects.some(object => object.id === id)))]
      state.selectedIds = state.selectedIds.filter(id => state.units.some(unit => unit.id === id && unit.groupId === state.activeNationId))
      if (state.buildPlan?.groupId !== state.activeNationId) state.buildPlan = null
      state.visibility ??= {}
      if (!Object.keys(state.visibility ?? {}).length) refreshVisibility(state)
      if (state.status === 'running') checkVictory(state)
    },
    RESET(state: GameState, scenario?: Scenario) {
      Object.assign(state, initialState(scenario))
    },
    DECLARE_RIVALRY(state: GameState, id: number) {
      if (state.status === 'running') setRelation(state, id, 'enemy')
    },
    FORM_ALLIANCE(state: GameState, id: number) {
      if (state.status === 'running') setRelation(state, id, 'ally')
    },
    TOGGLE_PAUSE(state: GameState) {
      if (state.status === 'finished') return
      state.status = state.status === 'running' ? 'paused' : 'running'
      checkVictory(state)
    },
    END_TURN(state: GameState) {
      if (state.status !== 'running') return
      const order = turnOrder(state)
      if (!order.length) return
      state.activeNationId = order[(order.indexOf(state.activeNationId) + 1) % order.length]
      state.turnNumber++
      state.usedBuildingIds = state.usedBuildingIds.filter(id =>
        state.objects.some(object => object.id === id && object.groupId !== state.activeNationId))
      state.usedUnitIds = state.usedUnitIds.filter(id =>
        state.units.some(unit => unit.id === id && unit.groupId !== state.activeNationId))
      state.selectedId = null
      state.selectedIds = []
      state.buildPlan = null
      refreshVisibility(state)
    },

    SELECT(state: GameState, payload: number | null | { id: number | null; append?: boolean }) {
      if (state.status !== 'running') return
      const id = typeof payload === 'object' && payload !== null ? payload.id : payload
      const append = typeof payload === 'object' && payload !== null ? Boolean(payload.append) : false
      state.buildPlan = null

      if (id === null) {
        state.selectedId = null
        state.selectedIds = []
        return
      }

      const unit = state.units.find(item => item.id === id)
      const entity = unit ?? state.objects.find(item => item.id === id)
      if (entity && !isVisible(state, state.activeNationId, entity)) return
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
      if (state.status !== 'running') return
      const unit = state.units.find(unit => unit.id === unitId)
      if (unit?.groupId === state.activeNationId && !state.usedUnitIds.includes(unitId)) {
        const command: MoveCommand = { type: 'move', target: clampToMap(target, state.map) }
        if (!findRoute(state, unit, command.target)) return
        enqueue(state, unitId, command, append)
        state.usedUnitIds.push(unitId)
      }
    },
    MOVE_SELECTED(state: GameState, { target, append = false }: { target: Point; append?: boolean }) {
      if (state.status !== 'running') return
      const units = selectedUnits(state).filter(unit => !state.usedUnitIds.includes(unit.id))
      const targets = findTargetPoints(state, units, clampToMap(target, state.map))
      for (const unit of units) {
        if (state.usedUnitIds.includes(unit.id)) continue
        const unitTarget = targets.get(unit.id)
        if (!unitTarget) continue
        const command: MoveCommand = { type: 'move', target: unitTarget }
        if (!findRoute(state, unit, unitTarget)) continue
        enqueue(state, unit.id, command, append)
        state.usedUnitIds.push(unit.id)
      }
    },
    DELIVER_SELECTED(state: GameState, { warehouseId, append = false }: { warehouseId: number; append?: boolean }) {
      if (state.status !== 'running') return
      const warehouse = state.objects.find(object => object.id === warehouseId)
      if (warehouse?.type !== 'warehouse' || warehouse.groupId !== state.activeNationId) return
      for (const unit of selectedUnits(state)) {
        const cargo = Object.values(unit.cargo ?? {}).reduce((sum, amount) => sum + (amount ?? 0), 0)
        if (unit.type === 'worker' && cargo > 0 && !state.usedUnitIds.includes(unit.id) && canReachObject(state, unit, warehouse)) {
          enqueue(state, unit.id, { type: 'deliver', warehouseId }, append)
          state.usedUnitIds.push(unit.id)
        }
      }
    },
    GATHER_SELECTED(state: GameState, { targetId, append = false }: { targetId: number; append?: boolean }) {
      if (state.status !== 'running') return
      const source = state.objects.find(object => object.id === targetId)
      if (!source || !OBJECT_TYPES[source.type]?.resource || !source.stock ||
          !isVisible(state, state.activeNationId, source)) return
      const warehouses = state.objects.filter(object => object.type === 'warehouse' && object.groupId === state.activeNationId)
      if (!warehouses.length) return
      for (const unit of selectedUnits(state)) {
        if (unit.type !== 'worker' || state.usedUnitIds.includes(unit.id) || !canReachObject(state, unit, source) ||
            !warehouses.some(warehouse => canReachObject(state, unit, warehouse))) continue
        enqueue(state, unit.id, { type: 'gather', targetId }, append)
        state.usedUnitIds.push(unit.id)
      }
    },
    DESTROY_SELECTED_UNIT(state: GameState) {
      if (state.status !== 'running') return
      for (const unit of selectedUnits(state)) {
        if (state.usedUnitIds.includes(unit.id)) continue
        removeEntity(state, unit.id)
      }
      refreshVisibility(state)
      checkVictory(state)
    },
    SPAWN_UNIT(state: GameState, type: string) {
      const building = state.objects.find(object => object.id === state.selectedId)
      if (!building) return
      const { position, cost } = recruitment(state, building, type)
      if (!position || !cost) return

      state.units.push({
        id: state.nextId++,
        type,
        position,
        groupId: state.activeNationId,
        health: UNIT_TYPES[type].maxHealth,
        ...(type === 'worker' ? { cargoCapacity: 10 } : {}),
      })
      pay(state.balances[state.activeNationId], cost)
      state.usedBuildingIds.push(building.id)
      refreshVisibility(state)
    },
    TRADE(state: GameState, trade: Trade) {
      const market = state.objects.find(object => object.id === state.selectedId)
      if (!market || market.type !== 'market' || buildingActionError(state, market)) return
      const balance = state.balances[state.activeNationId]
      const { error, income } = quoteTrade(balance, trade)
      if (error || !income) return
      balance[trade.from] -= trade.amount
      balance[trade.to] += income
      state.usedBuildingIds.push(market.id)
      checkVictory(state)
    },
    START_BUILDING(state: GameState, plan: BuildPlan) {
      if (state.status !== 'running' || plan.groupId !== state.activeNationId) return
      const cost = OBJECT_TYPES[plan.type]?.cost
      if (!cost || shortage(state.balances[state.activeNationId], cost)) return

      state.selectedId = null
      state.selectedIds = []
      state.buildPlan = plan
    },

    PLACE_BUILDING(state: GameState, point: Point) {
      const plan = state.buildPlan
      if (state.status !== 'running' || !plan || plan.groupId !== state.activeNationId) return
      const balance = state.balances[plan.groupId]
      const cost = OBJECT_TYPES[plan.type]?.cost
      if (!cost || shortage(balance, cost)) return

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
      pay(balance, cost)
      state.selectedId = building.id
      state.selectedIds = []
      state.buildPlan = null
      refreshVisibility(state)
    },
    ATTACK_SELECTED(state: GameState, { targetId, append = false }: { targetId: number; append?: boolean }) {
      if (state.status !== 'running') return
      const target = state.units.find(unit => unit.id === targetId) ?? state.objects.find(object => object.id === targetId)
      if (target?.health === undefined || target.groupId === undefined || !isVisible(state, state.activeNationId, target)) return
      for (const unit of selectedUnits(state)) {
        if (state.usedUnitIds.includes(unit.id)) continue
        if (areEnemies(state, unit.groupId, target.groupId) && canReachObject(state, unit, target)) {
          enqueue(state, unit.id, { type: 'attack', targetId }, append)
          state.usedUnitIds.push(unit.id)
        }
      }
    },
    ADVANCE_FRAME(state: GameState, seconds: number) {
      if (state.status === 'running') {
        checkVictory(state)
        if (state.status !== 'running') return
        advanceFrame(state, seconds)
        refreshVisibility(state)
      }
    },
  },
}
