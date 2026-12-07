import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { resolve } from 'node:path'

async function load(file) {
  const result = await build({ entryPoints: [resolve('src', file)], bundle: true, platform: 'node', format: 'esm', write: false, alias: { '@': resolve('src') } })
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].contents).toString('base64')}`)
}
const nav = await load('game/navigation.ts')
globalThis.DOMMatrix = class { inverse() { return this } }
const game = (await load('store/game.ts')).default
const map = () => ({ width: 500, height: 500, cell: 50, terrain: Array.from({ length: 10 }, () => Array(10).fill('land')) })
const worker = (id, x, y) => ({ id, type: 'worker', position: { x, y }, groupId: 1, health: 80 })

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
  game.mutations.moveTo(state, { unitId: id, target: { x: 100, y: 0 } })
  game.mutations.moveTo(state, { unitId: id, target: { x: 200, y: 0 }, append: true })
  assert.equal(state.commands[id].length, 2)
  game.mutations.moveTo(state, { unitId: id, target: { x: 300, y: 0 } })
  assert.equal(state.commands[id].length, 1)
  assert.deepEqual(state.commands[id][0].target, { x: 300, y: 0 })
})

test('the next queued command starts after the first reaches its destination', () => {
  const state = game.state()
  const unit = state.units.find(item => item.id === 7)
  game.mutations.moveTo(state, { unitId: unit.id, target: { x: 0, y: -50 } })
  game.mutations.moveTo(state, { unitId: unit.id, target: { x: 0, y: -100 }, append: true })
  game.mutations.advanceFrame(state, 1)
  assert.deepEqual(unit.position, { x: 0, y: -50 })
  assert.equal(state.commands[unit.id].length, 1)
  game.mutations.advanceFrame(state, 1)
  assert.deepEqual(unit.position, { x: 0, y: -100 })
  assert.equal(state.commands[unit.id], undefined)
})

test('construction and spawning use the same free-space check', () => {
  const state = game.state()
  game.mutations.startBuilding(state, { type: 'house', groupId: 1 })
  const count = state.objects.length
  game.mutations.placeBuilding(state, { x: 0, y: 0 })
  assert.equal(state.objects.length, count)
  game.mutations.select(state, 1)
  game.mutations.spawnUnit(state, 'worker')
  assert.equal(state.units.length, 7)
  const spawned = state.units.at(-1)
  assert.equal(nav.canPlace(state, spawned.position, { width: 24, height: 24 }, 'land', spawned.id), true)
})

test('two units sent to one point cannot overlap', () => {
  const state = game.state()
  const first = state.units.find(item => item.id === 7)
  const second = state.units.find(item => item.id === 8)
  const target = { x: 0, y: -100 }
  game.mutations.moveTo(state, { unitId: first.id, target })
  game.mutations.moveTo(state, { unitId: second.id, target })
  for (let frame = 0; frame < 60; frame++) game.mutations.advanceFrame(state, 0.1)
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
