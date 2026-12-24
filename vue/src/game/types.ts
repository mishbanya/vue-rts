export interface Point {
  x: number
  y: number
}

export interface Nation {
  id: number
  name: string
  color: string
}

export type Resource = 'wood' | 'stone' | 'ore' | 'gold'
export type Balance = Record<Resource, number>
export type Cost = Partial<Balance>

export interface ObjectType {
  resource?: Resource
  cost?: Cost
  name: string
  width: number
  height: number
  color: string
  maxHealth?: number
  spawnTypes?: string[]
}



export interface UnitType extends ObjectType {
  maxHealth: number
  damage: number
  attackRange: number
  attackSpeed: number
  speedPxPerSecond: number
  terrain: Terrain
}

// любой игровой объект
export interface GameObject {
  id: number
  type: string
  position: Point
  groupId?: number
}

// статичный объект на карте
export interface StaticObject extends GameObject {
  stock?: number
  type: string // из OBJECT_TYPES
  health?: number
}

export const directions = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'] as const
export type Direction = typeof directions[number]

// движущийся объект (юнит)
export interface Unit extends GameObject {
  cargo?: Partial<Balance>
  cargoCapacity?: number
  direction?: Direction
  cooldown?: number
  groupId: number
  health: number
}

export interface MoveCommand {
  type: 'move'
  target: Point
  route?: Point[]
}

export type Terrain = 'land' | 'water'

export interface AttackCommand {
  type: 'attack'
  targetId: number
  destination?: Point
  route?: Point[]
}

export interface DeliverCommand {
  type: 'deliver'
  warehouseId: number
  destination?: Point
  route?: Point[]
}

export interface GatherCommand {
  type: 'gather'
  targetId: number
  warehouseId?: number
  phase?: 'source' | 'harvest' | 'warehouse'
  progress?: number
  destination?: Point
  route?: Point[]
}

export type UnitCommand = MoveCommand | AttackCommand | DeliverCommand | GatherCommand
export type DeliveryCommand = DeliverCommand
