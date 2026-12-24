import { emptyBalance } from './scenario'
import type { GameState } from '../store/game'

export function areEnemies(state: GameState, first: number, second: number): boolean {
  return first !== second && state.relations[first]?.[second] !== 'ally'
}

export function statisticsFor(state: GameState, nationId: number) {
  return state.statistics[nationId] ??= {
    collected: emptyBalance(),
    unitsDestroyed: 0,
    buildingsDestroyed: 0,
  }
}

export function checkVictory(state: GameState): void {
  if (state.status === 'finished') return
  if (state.victory.mode === 'economy') {
    const winner = state.nations.find(nation => (state.balances[nation.id]?.gold ?? 0) >= state.victory.gold)
    if (winner) { state.winnerId = winner.id; state.status = 'finished' }
    return
  }
  const alive = new Set<number>()
  for (const unit of state.units) if (unit.health > 0) alive.add(unit.groupId)
  if (state.victory.mode === 'destruction') {
    for (const building of state.objects) if (building.groupId !== undefined && (building.health ?? 0) > 0) alive.add(building.groupId)
  }
  const winners = state.nations.filter(nation => alive.has(nation.id) &&
    ![...alive].some(other => areEnemies(state, nation.id, other)))
  if (winners.length === 1) { state.winnerId = winners[0].id; state.status = 'finished' }
}
