import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { resolve } from 'node:path'
import { reactive } from 'vue'

async function load(file) {
  const result = await build({ entryPoints: [resolve('src', file)], bundle: true, platform: 'node', format: 'esm', write: false, alias: { '@': resolve('src') } })
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].contents).toString('base64')}`)
}
globalThis.DOMMatrix = class { inverse() { return this } }
const game = (await load('store/game.ts')).default
const { createScenario } = await load('game/scenario.ts')
const { refreshVisibility, isVisible } = await load('game/vision.ts')

function smallGame() {
  const scenario = createScenario('harvest-test', 12)
  scenario.units = [
    { id: 1, type: 'worker', groupId: 1, health: 80, position: { x: -50, y: -50 }, cargoCapacity: 10 },
    { id: 2, type: 'worker', groupId: 1, health: 80, position: { x: -50, y: 50 }, cargoCapacity: 10 },
    { id: 3, type: 'warrior', groupId: 2, health: 150, position: { x: 200, y: 200 } },
  ]
  scenario.objects = [
    { id: 4, type: 'forest', stock: 5, position: { x: 0, y: 0 } },
    { id: 5, type: 'warehouse', groupId: 1, health: 350, position: { x: -150, y: 0 } },
  ]
  return game.state(scenario)
}

test('visibility snapshots can be updated from reactive Vuex state', () => {
  const state = smallGame()
  state.objects.push({ id: 6, type: 'house', groupId: 2, health: 200, position: { x: 0, y: 0 } })
  const reactiveState = reactive(state)
  assert.doesNotThrow(() => refreshVisibility(reactiveState))
  assert.deepEqual(reactiveState.visibility[1].knownBuildings[6].position, { x: 0, y: 0 })
})

test('orders, simulation and fog follow the active nation across a saved turn', () => {
  const state = smallGame()
  game.mutations.SELECT(state, 1)
  game.mutations.GATHER_SELECTED(state, { targetId: 4 })
  assert.deepEqual(state.usedUnitIds, [1])
  game.mutations.END_TURN(state)
  assert.equal(state.activeNationId, 2)
  assert.equal(state.playerId, 1)
  assert.deepEqual(state.selectedIds, [])
  const workerBefore = structuredClone(state.units[0].position)
  game.mutations.ADVANCE_FRAME(state, 1)
  assert.deepEqual(state.units[0].position, workerBefore)
  const restored = game.state()
  game.mutations.RESTORE_MATCH(restored, structuredClone(state))
  assert.equal(restored.activeNationId, 2)
  assert.deepEqual(restored.usedUnitIds, [1])
  game.mutations.END_TURN(restored)
  game.mutations.END_TURN(restored)
  assert.equal(restored.activeNationId, 1)
  assert.deepEqual(restored.usedUnitIds, [])
  game.mutations.ADVANCE_FRAME(restored, 1)
  assert.notDeepEqual(restored.units[0].position, workerBefore)
})

test('one successful order per unit and turn; rejected orders do not count', () => {
  const state = smallGame()
  game.mutations.SELECT(state, 1)
  game.mutations.ATTACK_SELECTED(state, { targetId: 5 })
  assert.deepEqual(state.usedUnitIds, [])
  game.mutations.GATHER_SELECTED(state, { targetId: 4 })
  assert.deepEqual(state.usedUnitIds, [1])
  game.mutations.MOVE_TO(state, { unitId: 1, target: { x: 100, y: 0 }, append: true })
  assert.equal(state.commands[1].length, 1)
  game.mutations.SELECT(state, { id: 2, append: true })
  game.mutations.GATHER_SELECTED(state, { targetId: 4 })
  assert.deepEqual(state.usedUnitIds, [1, 2])
  game.mutations.END_TURN(state)
  assert.equal(state.activeNationId, 2)
  const before = structuredClone(state.units[0].position)
  game.mutations.ADVANCE_FRAME(state, 1)
  assert.deepEqual(state.units[0].position, before)
  game.mutations.END_TURN(state)
  game.mutations.END_TURN(state)
  assert.equal(state.activeNationId, 1)
  assert.deepEqual(state.usedUnitIds, [])
})

test('two workers exhaust one source and deliver each unit exactly once', () => {
  const state = smallGame()
  game.mutations.SELECT(state, 1)
  game.mutations.SELECT(state, { id: 2, append: true })
  game.mutations.GATHER_SELECTED(state, { targetId: 4 })
  for (let i = 0; i < 300; i++) game.mutations.ADVANCE_FRAME(state, 0.1)
  assert.equal(state.objects.some(object => object.id === 4), false)
  assert.equal(state.balances[1].wood, 5)
  assert.equal(state.statistics[1].collected.wood, 5)
  assert.equal(state.units[0].cargo, undefined)
  assert.equal(state.units[1].cargo, undefined)
  for (let i = 0; i < 20; i++) game.mutations.ADVANCE_FRAME(state, 0.1)
  assert.equal(state.balances[1].wood, 5)
})

test('fog retains explored terrain and known buildings while hiding enemy units', () => {
  const state = smallGame()
  state.objects.push({ id: 6, type: 'house', groupId: 2, health: 300, position: { x: 250, y: 0 } })
  state.units.push({ id: 7, type: 'warrior', groupId: 2, health: 150, position: { x: 250, y: 50 } })
  refreshVisibility(state)
  assert.equal(isVisible(state, 1, state.objects.at(-1)), false)
  game.mutations.SELECT(state, 1)
  game.mutations.ATTACK_SELECTED(state, { targetId: 7 })
  assert.equal(state.commands[1], undefined)
  assert.deepEqual(state.usedUnitIds, [])
  game.mutations.SELECT(state, 7)
  assert.equal(state.selectedId, 1)
  state.units[0].position = { x: 100, y: 0 }
  refreshVisibility(state)
  assert.equal(isVisible(state, 1, state.objects.at(-1)), true)
  assert.ok(state.visibility[1].knownBuildings[6])
  state.units[0].position = { x: -50, y: -50 }
  refreshVisibility(state)
  assert.equal(isVisible(state, 1, state.units.at(-1)), false)
  assert.ok(state.visibility[1].knownBuildings[6])
  assert.ok(state.visibility[1].explored.length > state.visibility[1].visible.length)
})

test('a saved gathering order keeps cargo, progress and reconnaissance through pause and load', async t => {
  const { saveMatch, loadMatch } = await load('game/saves.ts')
  const records = new Map()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (key, value) => records.set(key, value),
    getItem: key => records.get(key) ?? null,
  } })
  t.after(() => original ? Object.defineProperty(globalThis, 'localStorage', original) : delete globalThis.localStorage)
  const state = smallGame()
  game.mutations.SELECT(state, 1)
  game.mutations.GATHER_SELECTED(state, { targetId: 4 })
  for (let i = 0; i < 15; i++) game.mutations.ADVANCE_FRAME(state, 0.1)
  saveMatch(1, state)
  const saved = structuredClone(state)
  game.mutations.END_TURN(state)
  game.mutations.RESTORE_MATCH(state, loadMatch(1))
  assert.deepEqual(state.commands, saved.commands)
  assert.deepEqual(state.units[0].cargo, saved.units[0].cargo)
  assert.deepEqual(state.usedUnitIds, saved.usedUnitIds)
  assert.deepEqual(state.visibility, saved.visibility)
  game.mutations.TOGGLE_PAUSE(state)
  const paused = structuredClone(state)
  game.mutations.ADVANCE_FRAME(state, 10)
  assert.deepEqual(state, paused)
})

test('empty delivery and unreachable warehouse do not consume a worker action', () => {
  const state = smallGame()
  game.mutations.SELECT(state, 1)
  state.units[0].cargo = {}
  game.mutations.DELIVER_SELECTED(state, { warehouseId: 5 })
  assert.deepEqual(state.usedUnitIds, [])
  state.units[0].position = { x: 0, y: 0 }
  state.objects.find(item => item.id === 4).position = { x: 50, y: 0 }
  state.objects.find(item => item.id === 5).position = { x: -200, y: 0 }
  for (const row of state.map.terrain) row[3] = 'water'
  refreshVisibility(state)
  game.mutations.GATHER_SELECTED(state, { targetId: 4 })
  assert.deepEqual(state.usedUnitIds, [])
  assert.equal(state.commands[1], undefined)
})
