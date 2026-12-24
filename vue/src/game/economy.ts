import { OBJECT_TYPES, UNIT_TYPES } from './config'
import { findSpawnPoint } from './placement'
import { resourceKeys } from './scenario'
import type { Balance, Cost, Resource, StaticObject, Unit } from './types'
import type { GameState } from '../store/game'
import { statisticsFor } from './match'

export interface Trade {
  from: Resource
  to: Resource
  amount: number
}

export function shortage(balance: Balance | undefined, cost: Cost): string {
  if (!balance) return 'Нет баланса нации.'
  for (const resource of resourceKeys) {
    const needed = cost[resource] ?? 0
    if (needed > balance[resource]) return `Недостаточно ресурса: ${resource}.`
  }
  return ''
}

export function pay(balance: Balance, cost: Cost): void {
  for (const resource of resourceKeys) balance[resource] -= cost[resource] ?? 0
}

export function buildingActionError(state: GameState, building: StaticObject): string {
  if (state.status !== 'running') return 'Матч сейчас не активен.'
  if (building.groupId !== state.activeNationId) return 'Это здание другой нации.'
  if (state.usedBuildingIds.includes(building.id)) return 'Здание уже выполнило действие в этом ходу.'
  return ''
}

export function recruitment(state: GameState, building: StaticObject, unitType: string) {
  const buildingError = buildingActionError(state, building)
  const type = UNIT_TYPES[unitType]
  const permitted = OBJECT_TYPES[building.type]?.spawnTypes?.includes(unitType)
  const cost = type?.cost
  if (buildingError || !permitted || !cost) return { error: buildingError || 'Нельзя нанять этого юнита.', position: undefined, cost: undefined }
  const balanceError = shortage(state.balances[state.activeNationId], cost)
  if (balanceError) return { error: balanceError, position: undefined, cost }
  const position = findSpawnPoint(state, building, type)
  return { error: position ? '' : 'Рядом со зданием нет свободного места.', position, cost }
}

export function quoteTrade(balance: Balance, trade: Trade) {
  if (!trade || !resourceKeys.includes(trade.from) || !resourceKeys.includes(trade.to) || trade.from === trade.to ||
      !Number.isSafeInteger(trade.amount) || trade.amount < 1) {
    return { error: 'Укажите разные ресурсы и целое положительное количество.', commission: 0, income: 0 }
  }
  if (balance[trade.from] < trade.amount) return { error: 'Недостаточно ресурсов для обмена.', commission: 0, income: 0 }
  const commission = Math.max(1, Math.ceil(trade.amount / 10))
  const income = trade.amount - commission
  return { error: income > 0 ? '' : 'Слишком маленькое количество для обмена.', commission, income }
}

export function unloadCargo(state: GameState, unit: Unit, warehouse: StaticObject): void {
  if (unit.type !== 'worker' || warehouse.type !== 'warehouse' || warehouse.groupId !== unit.groupId || !unit.cargo) return
  const balance = state.balances[unit.groupId]
  if (!balance) return
  const statistics = statisticsFor(state, unit.groupId)
  for (const resource of resourceKeys) {
    const quantity = unit.cargo[resource] ?? 0
    if (quantity <= 0) continue
    balance[resource] += quantity
    statistics.collected[resource] += quantity
  }
  unit.cargo = undefined
}
