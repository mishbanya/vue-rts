import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { resolve } from 'node:path'

async function load(file) {
  const result = await build({ entryPoints: [resolve('src', file)], bundle: true, platform: 'node', format: 'esm', write: false, alias: { '@': resolve('src') } })
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].contents).toString('base64')}`)
}
const nav = await load('game/navigation.ts')
const vision = await load('game/vision.ts')
globalThis.DOMMatrix = class { inverse() { return this } }
const game = (await load('store/game.ts')).default
const map = () => ({ width: 500, height: 500, cell: 50, terrain: Array.from({ length: 10 }, () => Array(10).fill('land')) })
const worker = (id, x, y) => ({ id, type: 'worker', position: { x, y }, groupId: 1, health: 80 })

test('editor preview matches placement, including the whole footprint and terrain', async () => {
  const { createScenario } = await load('game/scenario.ts')
  const { editorPlacement, editCell } = await load('game/editor.ts')
  const scenario = createScenario('preview', 8)
  const point = { x: -99, y: -70 }
  const preview = tool => editorPlacement(scenario, point, tool, 10)
  assert.equal(preview('water'), undefined)
  assert.equal(preview('boat').valid, false)
  assert.equal(preview('worker').valid, true)
  const castle = preview('castle')
  assert.equal(castle.valid, true)
  assert.equal(editCell(scenario, point, 'castle', 1, 10), undefined)
  assert.deepEqual(scenario.objects[0].position, castle.position)
  assert.equal(preview('worker').valid, false)
  assert.equal(editorPlacement(scenario, { x: 45, y: 45 }, 'house', 10).valid, false)
  assert.equal(editorPlacement(scenario, { x: 110, y: 110 }, 'castle', 10).valid, false)
  assert.equal(editorPlacement(scenario, { x: 110, y: 110 }, 'forest', 0).valid, false)
})

test('an archer can fire across a channel while a warrior keeps its unused action', () => {
  const archer = { ...worker(1, -75, 25), type: 'archer', health: 90 }
  const warrior = { ...worker(2, -75, -25), type: 'warrior', health: 150 }
  const target = { ...worker(3, 75, 25), groupId: 2 }
  const terrain = map()
  for (const row of terrain.terrain) row[5] = 'water'
  const state = game.state()
  Object.assign(state, { map: terrain, objects: [], units: [archer, warrior, target], selectedIds: [1, 2] })
  vision.refreshVisibility(state)
  const m = game.mutations
  m.ATTACK_SELECTED(state, { targetId: 3 })
  assert.deepEqual(state.usedUnitIds, [1])
  m.ADVANCE_FRAME(state, 0.1)
  assert.equal(state.units[2].health, 68)
  assert.deepEqual(state.units[0].position, archer.position)
  assert.equal(state.units[0].direction, 'E')
  m.TOGGLE_PAUSE(state)
  m.ADVANCE_FRAME(state, 8)
  m.TOGGLE_PAUSE(state)
  m.END_TURN(state)
  m.ADVANCE_FRAME(state, 8)
  assert.equal(state.units[0].cooldown, 7)
  m.END_TURN(state)
  m.END_TURN(state)
  m.ADVANCE_FRAME(state, 7)
  assert.equal(state.units[2].health, 56)
  m.FORM_ALLIANCE(state, 2)
  assert.equal(state.commands[1], undefined)
  m.ATTACK_SELECTED(state, { targetId: 3 })
  assert.equal(state.commands[2], undefined)
})

test('an archer pursues a retreating unit and stops at bow range', () => {
  const state = game.state()
  const archer = { ...worker(1, -125, 25), type: 'archer' }
  const enemy = { ...worker(2, 25, 25), groupId: 2 }
  Object.assign(state, { map: map(), units: [archer, enemy], objects: [], selectedIds: [1] })
  vision.refreshVisibility(state)
  game.mutations.ATTACK_SELECTED(state, { targetId: 2 })
  game.mutations.ADVANCE_FRAME(state, 0.1)
  enemy.position.x = 175
  game.mutations.ADVANCE_FRAME(state, 2)
  assert.equal(archer.position.x, 175 - 150 - 14 - 12)
  game.mutations.ADVANCE_FRAME(state, 5)
  assert.equal(enemy.health, 56)
})

test('warrior and archer destroy a building at their own ranges and credit one kill', () => {
  for (const [type, range, damage, radius] of [['warrior', 5, 20, 16], ['archer', 150, 12, 14]]) {
    const state = game.state()
    const unit = { ...worker(1, -125, 25), type }
    const house = { id: 2, type: 'house', position: { x: 100, y: 0 }, groupId: 2, health: damage }
    Object.assign(state, { map: map(), units: [unit], objects: [house], selectedIds: [1] })
    vision.refreshVisibility(state)
    game.mutations.ATTACK_SELECTED(state, { targetId: 2 })
    for (let frame = 0; frame < 20; frame++) game.mutations.ADVANCE_FRAME(state, 0.1)
    assert.equal(unit.position.x, 50 - radius - range)
    assert.equal(state.objects.length, 0)
    assert.equal(state.statistics[1].buildingsDestroyed, 1)
    assert.equal(state.winnerId, 1)
    assert.equal(state.visibility[1].knownBuildings[2], undefined)
  }
})

test('visibility stays stable until a scout changes cells and fog strips respect row boundaries', () => {
  const state = game.state()
  const initial = state.visibility[1]
  game.mutations.ADVANCE_FRAME(state, 0.1)
  assert.equal(state.visibility[1], initial)
  game.mutations.MOVE_TO(state, { unitId: 7, target: { x: 0, y: -100 } })
  game.mutations.ADVANCE_FRAME(state, 0.1)
  assert.notEqual(state.visibility[1], initial)
  const after = state.visibility[1]
  game.mutations.ADVANCE_FRAME(state, 0.1)
  assert.equal(state.visibility[1], after)
  const fog = vision.fogStrips(map(), { visible: [0, 3], explored: [0, 1, 2, 3] })
  assert.equal(fog.length, 11)
  assert.deepEqual(fog.slice(0, 3).map(strip => [strip.key, strip.width, strip.explored]),
    [[1, 100, true], [4, 300, false], [10, 500, false]])
})

test('workers share a finite source and deliver full and partial loads only once', () => {
  const state = game.state()
  const source = { id: 4, type: 'forest', position: { x: 25, y: 25 }, stock: 23 }
  const warehouse = { id: 3, type: 'warehouse', position: { x: -150, y: 0 }, groupId: 1, health: 350 }
  Object.assign(state, {
    map: map(), units: [worker(1, -25, 25), worker(2, 25, -25)], objects: [warehouse, source],
    selectedIds: [1, 2], victory: { mode: 'economy', gold: 1000 },
  })
  vision.refreshVisibility(state)
  const wood = state.balances[1].wood
  game.mutations.GATHER_SELECTED(state, { targetId: 4 })
  assert.deepEqual(state.usedUnitIds, [1, 2])
  for (let frame = 0; frame < 500; frame++) game.mutations.ADVANCE_FRAME(state, 0.1)
  assert.deepEqual(state.commands, {})
  assert.equal(state.balances[1].wood, wood + 23)
  assert.equal(state.statistics[1].collected.wood, 23)
  assert.deepEqual(state.objects, [warehouse])
})

test('starting a scenario copies the setup and clears the previous session', async () => {
  const { createScenario } = await load('game/scenario.ts')
  const scenario = createScenario('islands', 12)
  scenario.playerId = 3
  scenario.balances[3].gold = 70
  scenario.victory = { mode: 'economy', gold: 250 }
  const state = game.state()
  state.commands[7] = [{ type: 'move', target: { x: 0, y: 0 } }]
  state.visibility[1] = { explored: [1], visible: [] }
  state.statistics[1] = { unitsDestroyed: 1 }
  game.mutations.RESET(state, scenario)
  assert.deepEqual([state.map.width, state.map.height, state.playerId, state.nextId], [600, 600, 3, 1])
  assert.deepEqual([state.commands, state.statistics], [{}, {}])
  assert.ok(Object.values(state.visibility).every(item => item.explored.length === 0 && item.visible.length === 0))
  assert.deepEqual(state.victory, scenario.victory)
  state.balances[3].gold++
  assert.equal(scenario.balances[3].gold, 70)
})

test('editor placement, terrain and resource stocks survive a scenario round trip', async () => {
  const { createScenario } = await load('game/scenario.ts')
  const { editCell } = await load('game/editor.ts')
  const scenario = createScenario('delta', 8)
  const paint = (x, y, tool) => editCell(scenario, { x, y }, tool, 2, 73)
  assert.equal(paint(0, 0, 'water'), undefined)
  assert.equal(paint(0, 0, 'boat'), undefined)
  assert.ok(paint(0, 0, 'land'))
  assert.ok(paint(0, 0, 'worker'))
  assert.equal(paint(-95, -95, 'gold'), undefined)
  assert.equal(paint(60, -95, 'warehouse'), undefined)
  assert.ok(paint(190, 190, 'market'))
  const state = game.state(JSON.parse(JSON.stringify(scenario)))
  assert.deepEqual(state.objects.map(o => [o.type, o.groupId, o.stock]), [['gold', undefined, 73], ['warehouse', 2, undefined]])
  assert.equal(state.units[0].groupId, 2)
  paint(25, 25, 'erase')
  assert.equal(paint(0, 0, 'land'), undefined)
  assert.equal(scenario.units.length, 0)
  assert.equal(state.units.length, 1)
})

test('match slots independently restore movement, combat and delivery progress', t => {
  const records = new Map()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (key, value) => records.set(key, value),
    getItem: key => records.get(key) ?? null,
  } })
  t.after(() => original ? Object.defineProperty(globalThis, 'localStorage', original) : delete globalThis.localStorage)
  const state = game.state()
  const context = { state, commit: (key, payload) => game.mutations[key](state, payload) }
  const save = slot => game.actions.saveMatch(context, slot)
  const restore = slot => game.actions.loadMatch(context, slot)
  const tick = seconds => game.mutations.ADVANCE_FRAME(state, seconds)

  game.mutations.MOVE_TO(state, { unitId: 7, target: { x: 0, y: -150 } })
  game.mutations.MOVE_TO(state, { unitId: 7, target: { x: 0, y: -200 }, append: true })
  tick(0.5)
  save(1)
  tick(0.5)
  const movement = structuredClone(state)
  game.mutations.RESET(state)

  state.units = [worker(1, 0, 0), { ...worker(2, 28, 0), groupId: 2 }]
  state.selectedIds = [1]
  game.mutations.ATTACK_SELECTED(state, { targetId: 2 })
  tick(0.1)
  tick(2)
  save(2)
  tick(3)
  const combat = structuredClone(state)
  assert.equal(combat.units[1].health, 70)

  state.units[0].cargo = { wood: 8 }
  state.commands[1] = [{ type: 'deliver', warehouseId: 4, progress: 0.6 }, ...state.commands[1]]
  state.visibility[1] = { explored: [2, 3], visible: [3] }
  state.statistics[1] = { collected: { wood: 9 }, unitsDestroyed: 1, buildingsDestroyed: 0 }
  state.balances[1].wood = 9
  state.relations[1][2] = 'ally'
  state.status = 'paused'
  save(3)
  const delivery = structuredClone(state)
  restore(1)
  tick(0.5)
  assert.deepEqual(state, movement)
  restore(2)
  tick(3)
  assert.deepEqual(state, combat)
  restore(3)
  tick(1)
  assert.deepEqual(state, delivery)
  records.set('vue-rts:match:3', '{')
  assert.throws(() => restore(3))
  assert.deepEqual(state, delivery)
})

test('terrain blocks an entire movement segment and a fully blocked crossing', () => {
  const state = { map: map(), objects: [], units: [worker(1, -150, 0)] }
  for (const row of state.map.terrain) row[5] = 'water'
  assert.equal(nav.canTravel(state, state.units[0].position, { x: 150, y: 0 }, state.units[0]), false)
  assert.equal(nav.findRoute(state, state.units[0], { x: 150, y: 0 }), null)
  const boat = { ...worker(2, 25, 0), type: 'boat' }
  state.units.push(boat)
  assert.equal(nav.canPlace(state, boat.position, { width: 30, height: 30 }, 'water', boat.id), true)
})

test('occupied locations are rejected and a route goes around an object', () => {
  const unit = worker(1, -150, 0)
  const state = { map: map(), objects: [{ id: 2, type: 'tree', position: { x: 0, y: 0 } }], units: [unit] }
  assert.equal(nav.canTravel(state, unit.position, { x: 150, y: 0 }, unit), false)
  const route = nav.findRoute(state, unit, { x: 150, y: 0 })
  assert.ok(route && route.length > 1)
  let position = unit.position
  for (const waypoint of route) {
    assert.equal(nav.canTravel(state, position, waypoint, unit), true)
    position = waypoint
  }
  state.units.push(worker(3, 150, 0))
  assert.equal(nav.canPlace(state, { x: 150, y: 0 }, { width: 24, height: 24 }, 'land', unit.id), false)
})

test('Shift queues movement; ordinary movement replaces the queue', () => {
  const state = game.state()
  const id = state.units[0].id
  game.mutations.MOVE_TO(state, { unitId: id, target: { x: 100, y: 0 } })
  game.mutations.MOVE_TO(state, { unitId: id, target: { x: 200, y: 0 }, append: true })
  assert.equal(state.commands[id].length, 1)
  for (let i = 0; i < state.nations.length; i++) game.mutations.END_TURN(state)
  game.mutations.MOVE_TO(state, { unitId: id, target: { x: 200, y: 0 }, append: true })
  assert.equal(state.commands[id].length, 2)
  for (let i = 0; i < state.nations.length; i++) game.mutations.END_TURN(state)
  game.mutations.MOVE_TO(state, { unitId: id, target: { x: 300, y: 0 } })
  assert.equal(state.commands[id].length, 1)
  assert.deepEqual(state.commands[id][0].target, { x: 300, y: 0 })
})

test('the next queued command starts after the first reaches its destination', () => {
  const state = game.state()
  const unit = state.units.find(item => item.id === 7)
  game.mutations.MOVE_TO(state, { unitId: unit.id, target: { x: 0, y: -50 } })
  for (let i = 0; i < state.nations.length; i++) game.mutations.END_TURN(state)
  game.mutations.MOVE_TO(state, { unitId: unit.id, target: { x: 0, y: -100 }, append: true })
  game.mutations.ADVANCE_FRAME(state, 1)
  assert.deepEqual(unit.position, { x: 0, y: -50 })
  assert.equal(state.commands[unit.id].length, 1)
  game.mutations.ADVANCE_FRAME(state, 1)
  assert.deepEqual(unit.position, { x: 0, y: -100 })
  assert.equal(state.commands[unit.id], undefined)
})

test('construction and spawning use the same free-space check', () => {
  const state = game.state()
  game.mutations.START_BUILDING(state, { type: 'house', groupId: 1 })
  const count = state.objects.length
  game.mutations.PLACE_BUILDING(state, { x: 0, y: 0 })
  assert.equal(state.objects.length, count)
  game.mutations.SELECT(state, 1)
  game.mutations.SPAWN_UNIT(state, 'worker')
  assert.equal(state.units.length, 7)
  const spawned = state.units.at(-1)
  assert.equal(nav.canPlace(state, spawned.position, { width: 24, height: 24 }, 'land', spawned.id), true)
})

test('two units sent to one point cannot overlap', () => {
  const state = game.state()
  const first = state.units.find(item => item.id === 7)
  const second = state.units.find(item => item.id === 9)
  const target = { x: 0, y: -100 }
  game.mutations.MOVE_TO(state, { unitId: first.id, target })
  game.mutations.MOVE_TO(state, { unitId: second.id, target })
  for (let frame = 0; frame < 60; frame++) game.mutations.ADVANCE_FRAME(state, 0.1)
  assert.ok(Math.abs(first.position.x - second.position.x) >= 24 || Math.abs(first.position.y - second.position.y) >= 24)
})

test('a unit finds a route around a building', () => {
  const unit = worker(1, -150, 0)
  const state = { map: map(), objects: [{ id: 2, type: 'house', position: { x: 0, y: 0 } }], units: [unit] }
  const route = nav.findRoute(state, unit, { x: 150, y: 0 })
  assert.ok(route && route.length > 1)
  let position = unit.position
  for (const waypoint of route) {
    assert.equal(nav.canTravel(state, position, waypoint, unit), true)
    position = waypoint
  }
})

test('attacks approach enemies, respect cooldown and preserve orders queued after a kill', () => {
  const state = game.state()
  const attacker = worker(1, -150, 0)
  const target = { ...worker(2, 70, 0), groupId: 2, health: 10 }
  Object.assign(state, { units: [attacker, target], objects: [], map: map(), selectedIds: [1] })
  vision.refreshVisibility(state)
  const dispatch = (name, payload) => game.actions[name]({
    commit: (mutation, value) => game.mutations[mutation](state, value),
  }, payload)
  dispatch('attackSelected', { targetId: 1 })
  assert.equal(state.commands[1], undefined)
  dispatch('attackSelected', { targetId: 2 })
  for (let i = 0; i < state.nations.length; i++) game.mutations.END_TURN(state)
  dispatch('moveTo', { unitId: 1, target: { x: 0, y: 120 }, append: true })
  for (let i = 0; i < 60 && target.health === 10; i++) dispatch('advanceFrame', 0.1)
  assert.equal(target.health, 5)
  dispatch('advanceFrame', 4)
  assert.equal(target.health, 5)
  dispatch('advanceFrame', 1)
  assert.equal(state.units.length, 1)
  assert.equal(state.commands[1][0].type, 'move')
})

test('a destroyed enemy building clears selection and all attacks against it', () => {
  const state = game.state()
  const target = state.objects[1]
  state.units[0].position = { x: target.position.x - 64, y: target.position.y }
  vision.refreshVisibility(state)
  state.selectedIds = [state.units[0].id, state.units[1].id]
  game.mutations.ATTACK_SELECTED(state, { targetId: target.id })
  target.health = 1
  game.mutations.SELECT(state, target.id)
  game.mutations.ADVANCE_FRAME(state, 0.1)
  assert.ok(!state.objects.some(object => object.id === target.id))
  assert.equal(state.selectedId, null)
  assert.deepEqual(state.commands, {})
})

test('player commands respect the scenario nation, including after loading an old selection', () => {
  const state = game.state()
  state.playerId = 2
  state.activeNationId = 2
  const m = game.mutations
  m.SELECT(state, 8)
  m.SELECT(state, { id: 7, append: true })
  assert.deepEqual(state.selectedIds, [8])
  m.SELECT(state, 7)
  assert.equal(game.getters.selected(state).id, 7)
  assert.deepEqual(state.selectedIds, [])
  m.MOVE_TO(state, { unitId: 7, target: { x: 0, y: 30 } })
  m.MOVE_SELECTED(state, { target: { x: 0, y: 30 } })
  m.ATTACK_SELECTED(state, { targetId: 8 })
  m.DESTROY_SELECTED_UNIT(state)
  assert.deepEqual(state.commands, {})
  assert.equal(state.units.length, 6)
  m.SELECT(state, 1)
  m.SPAWN_UNIT(state, 'worker')
  assert.equal(state.units.length, 6)
  m.START_BUILDING(state, { type: 'house', groupId: 1 })
  assert.equal(state.buildPlan, null)
  m.RESTORE_MATCH(state, { ...state, selectedIds: [7, 8], buildPlan: { type: 'house', groupId: 1 } })
  assert.deepEqual(state.selectedIds, [8])
  assert.equal(state.buildPlan, null)
  m.ATTACK_SELECTED(state, { targetId: 7 })
  assert.equal(state.commands[8][0].targetId, 7)
  m.SELECT(state, 2)
  m.SPAWN_UNIT(state, 'worker')
  assert.equal(state.units.at(-1).groupId, 2)
  assert.equal(state.units.length, 7)
})
