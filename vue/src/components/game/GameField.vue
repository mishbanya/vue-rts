<template>
  <div
      ref="screenView"
      class="screen-view"
      :class="{ building: game.buildPlan }"
      @mousedown.left="onMapPress"
      @mousedown.middle.prevent="(event) => startDrag(event)"
      @wheel.prevent="zoomAtCursor"
      @contextmenu.prevent="(event) => moveSelected(event)"
      @mousemove="(event) => saveMouse(event)"
      @mouseleave="() => resetMouse()">

    <div class="world" :style="worldStyle">
      <div class="world-origin">
        <div v-for="cell in waterCells" :key="cell.key" class="water-cell"
             :style="{ left: cell.x + 'px', top: cell.y + 'px', width: game.map.cell + 'px', height: game.map.cell + 'px' }" />
        <GameObject
            v-for="o in visibleObjects"
            :key="o.id"
            :object="o"
            @contextmenu.prevent.stop="orderAtObject($event, o)"
            :type="OBJECT_TYPES[o.type]"
            :targeted="attackTargets.has(o.id)"
            :selected="o.id === game.selectedId"
            :group-color="store.getters['game/group'](o.groupId)?.color"
            @select="select(o.id)"/>

        <GameObject
            v-for="u in visibleUnits"
            :key="u.id"
            :direction="u.direction"
            :object="u"
            @contextmenu.prevent.stop="orderAtObject($event, u)"
            :type="UNIT_TYPES[u.type]"
            :targeted="attackTargets.has(u.id)"
            :selected="game.selectedId === u.id || selectedIds.has(u.id)"
            :group-color="store.getters['game/group'](u.groupId)?.color"
            @select="(event) => select(u.id, event.shiftKey)"/>

        <GameObject
            v-for="o in rememberedBuildings"
            :key="`memory-${o.id}`"
            class="remembered-building"
            :object="o"
            :type="OBJECT_TYPES[o.type]"
            :selected="false"
            :group-color="store.getters['game/group'](o.groupId)?.color" />

        <PlacementPreview v-if="preview" :placement="preview" />
        <div
            v-for="(cmd, index) in commands"
            :key="index"
            class="target-mark"
            :style="{ left: cmd.target.x + 'px', top: cmd.target.y + 'px' }" />
        <div v-for="strip in fog" :key="strip.key" class="fog-cell"
             :class="{ explored: strip.explored }"
             :style="{ left: strip.x + 'px', top: strip.y + 'px', width: strip.width + 'px', height: game.map.cell + 'px' }" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useStore } from 'vuex'
import type { GameState } from '@/store/game'
import GameObject from './GameObject.vue'
import PlacementPreview from './PlacementPreview.vue'
import { areEnemies } from '@/game/diplomacy'
import { CAMERA, OBJECT_TYPES, UNIT_TYPES } from '@/game/config'
import { buildingPlacement } from '@/game/placement'
import { clampToMap, projection, toWorldPoint } from '@/game/coords'
import { fogStrips, isVisible } from '@/game/vision'
import type { GameObject as Entity, MoveCommand, Point, Unit } from '@/game/types'

// перетаскивание камеры средней кнопкой мыши
// dragLast - позиция мыши, до которой камера уже сдвинута, dragCurrent - последняя позиция мыши
// не reactive: сдвиг применяется в игровом цикле (dragCamera), а не на каждое событие мыши
let dragging = false
let dragLast: Point = { x: 0, y: 0 }
let dragCurrent: Point = { x: 0, y: 0 }

const store = useStore<{ game: GameState }>()
const game = computed(() => store.state.game)
const selectedUnits = computed<Unit[]>(() => store.getters['game/selectedUnits'])
const selectedIds = computed(() => new Set(game.value.selectedIds))
const attackTargets = computed(() => {
  const targets = new Set<number>()
  for (const unit of game.value.units) {
    if (unit.groupId !== game.value.activeNationId) continue
    const command = game.value.commands[unit.id]?.[0]
    if (command?.type === 'attack') targets.add(command.targetId)
  }
  return targets
})
const vision = computed(() => game.value.visibility[game.value.activeNationId])
const visibleCells = computed(() => new Set(vision.value?.visible))
const visible = (entity: Entity) => isVisible(game.value, game.value.activeNationId, entity, visibleCells.value)
const visibleObjects = computed(() => game.value.objects.filter(visible))
const visibleUnits = computed(() => game.value.units.filter(visible))
const rememberedBuildings = computed(() => Object.values(vision.value?.knownBuildings ?? {}).filter(object => !visible(object)))
const fog = computed(() => fogStrips(game.value.map, vision.value))
const select = (id: number | null, append = false) => store.dispatch('game/select', { id, append })
const screenView = ref<HTMLElement | null>(null)
const camera = reactive({ x: 0, y: 0 })
const zoom = ref(1)
const mouse = reactive({ x: 0, y: 0, inside: false })
// стили карты: размер, шаг сетки и сдвиг под камеру
// translate ставит точку camera в центр экрана: если камера едет вправо, то карта уезжает влево
const worldStyle = computed(() => ({
  width: game.value.map.width + 'px',
  height: game.value.map.height + 'px',
  backgroundSize: game.value.map.cell + 'px ' + game.value.map.cell + 'px',
  transform: `translate(-50%, -50%) scale(${zoom.value}) translate(${-camera.x}px, ${-camera.y}px) ${projection}`,
}))

watch(() => game.value.map, () => {
  camera.x = camera.y = 0
  zoom.value = 1
  dragging = false
})

const commands = computed<MoveCommand[]>(() => store.getters['game/selectedCommands'])
const waterCells = computed(() => game.value.map.terrain.flatMap((row, rowIndex) =>
  row.flatMap((terrain, colIndex) => terrain === 'water' ? [{
    key: `${rowIndex}-${colIndex}`,
    x: colIndex * game.value.map.cell - game.value.map.width / 2,
    y: rowIndex * game.value.map.cell - game.value.map.height / 2,
  }] : [])))

const offsetFromCenter = (e: MouseEvent): Point => {
  const rect = screenView.value!.getBoundingClientRect()
  return {
    x: e.clientX - rect.left - rect.width / 2,
    y: e.clientY - rect.top - rect.height / 2,
  }
}

const toWorld = (e: MouseEvent): Point => {
  const offset = offsetFromCenter(e)
  return toWorldPoint({
    x: offset.x / zoom.value + camera.x,
    y: offset.y / zoom.value + camera.y,
  })
}

const preview = computed(() => {
  const plan = game.value.buildPlan
  const view = screenView.value
  if (!view || !plan || !mouse.inside || game.value.status !== 'running') return
  const point = toWorldPoint({
    x: (mouse.x - view.clientWidth / 2) / zoom.value + camera.x,
    y: (mouse.y - view.clientHeight / 2) / zoom.value + camera.y,
  })
  return buildingPlacement(game.value, plan.type, point)
})

const orderAtObject = (event: MouseEvent, target: Entity) => {
  if (!visible(target)) return
  if (OBJECT_TYPES[target.type]?.resource) {
    store.dispatch('game/gatherSelected', { targetId: target.id, append: event.shiftKey })
  } else if (target.type === 'warehouse' && target.groupId === game.value.activeNationId) {
    store.dispatch('game/deliverSelected', { warehouseId: target.id, append: event.shiftKey })
  } else if (target.groupId !== undefined && target.groupId !== game.value.activeNationId) {
    if (!areEnemies(game.value, game.value.activeNationId, target.groupId)) return
    store.dispatch('game/attackSelected', { targetId: target.id, append: event.shiftKey })
  } else {
    moveSelected(event)
  }
}

const onMapPress = (e: MouseEvent) => {
  if (game.value.buildPlan) {
    store.dispatch('game/placeBuilding', toWorld(e))
  } else {
    select(null)
  }
}

const zoomAtCursor = (e: WheelEvent) => {
  let delta = e.deltaY
  if (e.deltaMode === WheelEvent.DOM_DELTA_LINE) delta *= 16
  if (e.deltaMode === WheelEvent.DOM_DELTA_PAGE) delta *= screenView.value!.clientHeight

  const nextZoom = Math.max(CAMERA.minZoom, Math.min(CAMERA.maxZoom, zoom.value * Math.exp(-delta / 600)))
  const offset = offsetFromCenter(e)
  const shift = 1 / zoom.value - 1 / nextZoom
  camera.x += offset.x * shift
  camera.y += offset.y * shift
  zoom.value = nextZoom
  clampCamera()
}

const saveMouse = (e: MouseEvent) => {
  // окно ввода на странице и его размер
  const rect = screenView.value!.getBoundingClientRect()
  mouse.x = e.clientX - rect.left
  mouse.y = e.clientY - rect.top
  mouse.inside = true
}

const resetMouse = () => {
  mouse.inside = false
}

const moveSelected = (e: MouseEvent) => {
  if (!selectedUnits.value.length) {
    return
  }
  const point = toWorld(e)
  store.dispatch('game/moveSelected', { target: point, append: e.shiftKey })
}

const clampCamera = () => {
  const center = clampToMap(toWorldPoint(camera), game.value.map)
  const projected = projection.transformPoint(center)
  camera.x = projected.x
  camera.y = projected.y
}

const startDrag = (e: MouseEvent) => {
  dragging = true
  dragLast = { x: e.clientX, y: e.clientY }
  dragCurrent = dragLast
}

const onWindowMouseMove = (e: MouseEvent) => {
  if (!dragging) {
    return
  }
  dragCurrent = { x: e.clientX, y: e.clientY }
}

const onWindowMouseUp = (e: MouseEvent) => {
  if (e.button === 1) {
    // применяем сдвиг, накопленный после последнего кадра
    dragCamera()
    dragging = false
  }
}

const dragCamera = () => {
  if (!dragging) {
    return
  }
  camera.x -= (dragCurrent.x - dragLast.x) / zoom.value
  camera.y -= (dragCurrent.y - dragLast.y) / zoom.value
  dragLast = dragCurrent
  clampCamera()
}

const moveCamera = (secondsPassed: number) => {
  if (!screenView.value || !mouse.inside || dragging) {
    return
  }

  const width = screenView.value.clientWidth
  const height = screenView.value.clientHeight
  const step = CAMERA.speedPxPerSecond * secondsPassed / zoom.value

  if (mouse.x < CAMERA.edgePx) {
    camera.x -= step
  }
  if (mouse.x > width - CAMERA.edgePx) {
    camera.x += step
  }
  if (mouse.y < CAMERA.edgePx) {
    camera.y -= step
  }
  if (mouse.y > height - CAMERA.edgePx) {
    camera.y += step
  }

  clampCamera()
}

let frameId = 0
let lastTime = 0

const MILLIS_IN_SECOND = 1000
const MAX_FRAME_SECONDS = 0.1

const tick = (time: number) => {
  const secondsPassed = Math.min((time - lastTime) / MILLIS_IN_SECOND, MAX_FRAME_SECONDS)
  lastTime = time

  if (game.value.status === 'running') {
    dragCamera()
    moveCamera(secondsPassed)
    store.dispatch('game/advanceFrame', secondsPassed)
  }

  frameId = requestAnimationFrame(tick)
}

// компонент появился на странице - запускаем игровой цикл
onMounted(() => {
  lastTime = performance.now()
  frameId = requestAnimationFrame(tick)
  window.addEventListener('mousemove', onWindowMouseMove)
  window.addEventListener('mouseup', onWindowMouseUp)
})

// если ушли со страницы игры - останавливаем цикл
onUnmounted(() => {
  cancelAnimationFrame(frameId)
  window.removeEventListener('mousemove', onWindowMouseMove)
  window.removeEventListener('mouseup', onWindowMouseUp)
})
</script>

<style scoped lang="scss">
.screen-view {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #1a1a1a;
  user-select: none;
}

.world {
  position: absolute;
  left: 50%;
  top: 50%;
  background-color: #4a7c3a;
  background-image:
    linear-gradient(to right, rgba(0, 0, 0, 0.2) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(0, 0, 0, 0.2) 1px, transparent 1px);
}

.world-origin {
  position: absolute;
  left: 50%;
  top: 50%;
}
.water-cell {
  position: absolute;
  background: #256d9d;
  box-shadow: inset 0 0 0 1px #5bb4df;
  pointer-events: none;
}

.target-mark {
  z-index: 100000;
  position: absolute;
  width: 16px;
  height: 16px;
  margin: -8px 0 0 -8px;
  border: 2px solid #fff;
  border-radius: 50%;
  pointer-events: none;
}
.remembered-building { opacity: 0.45; pointer-events: none; }
.fog-cell { position: absolute; background: #080e14; pointer-events: none; }
.fog-cell.explored { background: rgba(8, 14, 20, 0.66); }

.building {
  cursor: crosshair;
}

.building .world-origin,
.building :deep(.model) {
  pointer-events: none;
}
</style>
