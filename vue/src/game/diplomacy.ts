import { UNIT_TYPES } from './config'
import type { GameState } from '../store/game'

export function areEnemies(state: GameState, from: number, to?: number) {
  return to !== undefined && from !== to && state.relations[from]?.[to] === 'enemy'
}

export function nationStrengths(state: GameState) {
  const strengths = Object.fromEntries(state.nations.map(nation => [nation.id, 0]))
  for (const unit of state.units) {
    if (unit.health > 0) strengths[unit.groupId] += UNIT_TYPES[unit.type].damage
  }
  return strengths
}

export function allianceDecision(state: GameState, recipient: number) {
  const proposer = state.activeNationId
  const strength = nationStrengths(state)
  const threatened = state.nations.some(({ id }) =>
    id !== proposer && areEnemies(state, recipient, id) && strength[id] > strength[recipient],
  )
  if (threatened) return 'threatened'
  return strength[recipient] > strength[proposer] ? 'refused' : 'accepted'
}

export function setRelation(state: GameState, other: number, relation: 'enemy' | 'ally') {
  const active = state.activeNationId
  if (active === other || !state.relations[active]?.[other] || !state.relations[other]?.[active]) return
  state.relations[active][other] = relation
  state.relations[other][active] = relation
  if (relation !== 'ally') return

  const owners = new Map([...state.objects, ...state.units].map(entity => [entity.id, entity.groupId]))
  for (const unit of state.units) {
    if (unit.groupId !== active && unit.groupId !== other) continue
    const queue = state.commands[unit.id]
    if (!queue) continue
    const ally = unit.groupId === active ? other : active
    const remaining = queue.filter(command => command.type !== 'attack' || owners.get(command.targetId) !== ally)
    if (!remaining.length) delete state.commands[unit.id]
    else if (remaining.length !== queue.length) state.commands[unit.id] = remaining
  }
}
