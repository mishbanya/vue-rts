import { emptyBalance, resources } from './scenario'
import type { GameState } from '../store/game'
import type { Unit } from './types'

export function emptyStatistics() {
  return { collected: emptyBalance(), unitsDestroyed: 0, buildingsDestroyed: 0 }
}

export type NationStatistics = ReturnType<typeof emptyStatistics>

export function statisticsRows(state: GameState) {
  return state.nations.map(nation => {
    const stats = state.statistics[nation.id]
    return {
      nation,
      collected: { ...emptyBalance(), ...stats?.collected },
      unitsDestroyed: stats?.unitsDestroyed ?? 0,
      buildingsDestroyed: stats?.buildingsDestroyed ?? 0,
    }
  })
}

export function creditDelivery(state: GameState, worker: Unit) {
  if (!worker.cargo) return
  const balance = state.balances[worker.groupId]
  for (const resource of Object.keys(resources) as (keyof typeof resources)[]) {
    const amount = worker.cargo[resource]
    if (!amount || !Number.isSafeInteger(amount) || amount < 0) continue
    const stats = state.statistics[worker.groupId] ??= emptyStatistics()
    balance[resource] += amount
    stats.collected[resource] = (stats.collected[resource] ?? 0) + amount
  }
  delete worker.cargo
}
