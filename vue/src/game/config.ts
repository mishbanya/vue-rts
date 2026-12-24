import type {Nation, ObjectType, StaticObject, Unit, UnitType} from './types'

// размер карты и cell - размер ячейики сетки в пикселях
export const MAP = { width: 3000, height: 2000, cell: 50 }

export const DEFAULT_NATIONS: Nation[] = [
  {id: 1, name: 'Нация 1', color: '#FFFF00'},
  {id: 2, name: 'Нация 2', color: '#FF00FF'},
  {id: 3, name: 'Нация 3', color: '#00ff48'}
]

// edgePx - зона у края экрана, где камера начинает двигаться
export const CAMERA = {
  speedPxPerSecond: 500,
  edgePx: 50,
  minZoom: 0.5,
  maxZoom: 3,
}

export const OBJECT_TYPES: Record<string, ObjectType> = {
  house: {
    name: 'Дом', width: 2 * MAP.cell, height: 2 * MAP.cell, color: '#a16207', maxHealth: 300,
    spawnTypes: ['worker'], cost: { wood: 40, stone: 15 },
  },
  castle: {
    name: 'Замок', width: 3 * MAP.cell, height: 3 * MAP.cell, color: '#6b7280', maxHealth: 1000,
    spawnTypes: ['warrior', 'archer'], cost: { wood: 80, stone: 60, ore: 30, gold: 20 },
  },
  warehouse: {
    name: 'Склад', width: 2 * MAP.cell, height: 2 * MAP.cell, color: '#926239', maxHealth: 350,
    cost: { wood: 30, stone: 10 },
  },
  market: {
    name: 'Рынок', width: 2 * MAP.cell, height: 2 * MAP.cell, color: '#ac5840', maxHealth: 350,
    cost: { wood: 50, stone: 20 },
  },
  forest: { name: 'Лес', width: 50, height: 50, color: '#296044', resource: 'wood' },
  stone: { name: 'Камень', width: 50, height: 50, color: '#707781', resource: 'stone' },
  ore: { name: 'Руда', width: 50, height: 50, color: '#854c39', resource: 'ore' },
  gold: { name: 'Золото', width: 50, height: 50, color: '#c69a2b', resource: 'gold' },
  tree: { name: 'Дерево', width: 30, height: 80, color: '#00ff00', resource: 'wood' },
}

export const UNIT_TYPES: Record<string, UnitType> = {
  worker: {
    name: 'Рабочий', width: 24, height: 24, color: '#0000ff', speedPxPerSecond: 80,
    maxHealth: 80, damage: 5, attackRange: 5, attackSpeed: 5, terrain: 'land', cost: { wood: 10, gold: 5 },
  },
  warrior: {
    name: 'Воин', width: 32, height: 32, color: '#ff0000', speedPxPerSecond: 150,
    maxHealth: 150, damage: 20, attackRange: 5, attackSpeed: 10, terrain: 'land', cost: { ore: 10, gold: 15 },
  },
  archer: { name: 'Лучник', width: 28, height: 28, color: '#f59e0b', speedPxPerSecond: 120, maxHealth: 90, damage: 12, attackRange: 150, attackSpeed: 7, terrain: 'land', cost: { wood: 10, ore: 8, gold: 12 } },
  boat: { name: 'Лодка', width: 30, height: 30, color: '#38bdf8', speedPxPerSecond: 110, maxHealth: 100, damage: 8, attackRange: 5, attackSpeed: 6, terrain: 'water' },
}

export const START_OBJECTS: StaticObject[] = [
  { id: 1, type: 'house', groupId: 1, health: OBJECT_TYPES.house.maxHealth, position: { x: -200, y: -150 } },
  { id: 2, type: 'house', groupId: 2, health: OBJECT_TYPES.house.maxHealth, position: { x: 350, y: 250 } },
  { id: 3, type: 'tree', stock: 10, position: { x: 150, y: -300 } },
  { id: 4, type: 'tree', stock: 10, position: { x: -350, y: 250 } },
  { id: 5, type: 'tree', stock: 10, position: { x: 550, y: -150 } },
  { id: 6, type: 'castle', groupId: 1, health: OBJECT_TYPES.castle.maxHealth, position: { x: -225, y: 175 } },
  { id: 13, type: 'market', groupId: 1, health: OBJECT_TYPES.market.maxHealth, position: { x: 150, y: -100 } },
  { id: 14, type: 'warehouse', groupId: 1, health: OBJECT_TYPES.warehouse.maxHealth, position: { x: 0, y: 300 } },
  { id: 15, type: 'warehouse', groupId: 2, health: OBJECT_TYPES.warehouse.maxHealth, position: { x: 400, y: 450 } },
  { id: 16, type: 'forest', stock: 30, position: { x: -400, y: -50 } },
  { id: 17, type: 'stone', stock: 25, position: { x: 300, y: -250 } },
  { id: 18, type: 'ore', stock: 20, position: { x: -400, y: 350 } },
  { id: 19, type: 'gold', stock: 15, position: { x: 450, y: -250 } },
]

export const START_UNITS: Unit[] = [
  { id: 7, type: 'worker', groupId: 1, health: UNIT_TYPES.worker.maxHealth, cargoCapacity: 10, position: { x: 0, y: 0 } },
  { id: 9, type: 'warrior', groupId: 1, health: UNIT_TYPES.warrior.maxHealth, position: { x: -100, y: 120 } },
  { id: 8, type: 'worker', groupId: 2, health: UNIT_TYPES.worker.maxHealth, cargoCapacity: 10, position: { x: 60, y: 40 } },
  { id: 10, type: 'warrior', groupId: 2, health: UNIT_TYPES.warrior.maxHealth, position: { x: 50, y: 80 } },
  { id: 11, type: 'warrior', groupId: 2, health: UNIT_TYPES.warrior.maxHealth,  position: { x: 100, y: 100 } },
  { id: 12, type: 'boat', groupId: 3, health: UNIT_TYPES.boat.maxHealth, position: { x: 700, y: 0 } },
]
