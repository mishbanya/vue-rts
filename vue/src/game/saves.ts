import type { GameState } from '../store/game'
import { alignBuildingBases } from './placement'

export const slots = [1, 2, 3] as const

function key(slot: number) {
  if (!slots.some(id => id === slot)) throw new Error('Неизвестный слот.')
  return 'vue-rts:match:' + slot
}

export function saveMatch(slot: number, state: GameState) {
  localStorage.setItem(key(slot), JSON.stringify({ version: 1, state }))
}

export function loadMatch(slot: number): GameState {
  const data = localStorage.getItem(key(slot))
  if (!data) throw new Error('Слот пуст.')
  const { version, state } = JSON.parse(data)
  if (version !== 1 || !Array.isArray(state?.map?.terrain) || !Array.isArray(state.units) ||
      !Array.isArray(state.objects) || !state.nations?.length || !state.victory || !state.commands ||
      !state.nations.some((nation: { id: number }) => nation.id === state.activeNationId) ||
      !Array.isArray(state.usedUnitIds) || !Array.isArray(state.usedBuildingIds)) {
    throw new Error('Несовместимый формат сохранения.')
  }
  return state.turnNumber === undefined ? alignBuildingBases(state) : state
}
