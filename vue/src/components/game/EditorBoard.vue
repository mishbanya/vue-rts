<template>
  <div class="viewport">
    <div class="board" :style="{ width: side * 32 + 'px', height: side * 32 + 'px' }"
      @mousemove="cursor = pointAt($event)" @mouseleave="cursor = undefined" @click="emit('paint', pointAt($event))">
      <div v-for="(row, y) in scenario.map.terrain" :key="y" class="row">
        <span v-for="(cell, x) in row" :key="x" :class="{ water: cell === 'water' }" />
      </div>
      <div v-for="item in markers" :key="item.id" class="marker" :style="item.style" :title="item.label">
        {{ item.label }}
      </div>
      <PlacementPreview v-if="preview" :placement="preview" :scale="32 / scenario.map.cell"
        :origin="{ x: scenario.map.width / 2, y: scenario.map.height / 2 }" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import PlacementPreview from './PlacementPreview.vue'
import { editorPlacement } from '@/game/editor'
import { OBJECT_TYPES, UNIT_TYPES } from '@/game/config'
import type { Scenario } from '@/game/scenario'
import type { Point } from '@/game/types'

const props = defineProps<{ scenario: Scenario; brush: string; stock: number }>()
const cursor = ref<Point>()
const preview = computed(() => cursor.value && editorPlacement(props.scenario, cursor.value, props.brush, props.stock))
const emit = defineEmits<{ paint: [point: Point] }>()
const side = computed(() => props.scenario.map.terrain.length)
const markers = computed(() => [...props.scenario.objects, ...props.scenario.units].map(entity => {
  const type = OBJECT_TYPES[entity.type] ?? UNIT_TYPES[entity.type]
  const scale = 32 / props.scenario.map.cell
  return {
    id: entity.id, label: type.name,
    style: {
      left: (entity.position.x + props.scenario.map.width / 2) * scale + 'px',
      top: (entity.position.y + props.scenario.map.height / 2) * scale + 'px',
      width: type.width * scale + 'px', height: type.height * scale + 'px',
      background: type.color, borderColor: props.scenario.nations.find(n => n.id === entity.groupId)?.color,
    },
  }
}))

function pointAt(event: MouseEvent) {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  return {
    x: ((event.clientX - rect.left) / rect.width - 0.5) * props.scenario.map.width,
    y: ((event.clientY - rect.top) / rect.height - 0.5) * props.scenario.map.height,
  }
}
</script>

<style scoped>
.viewport { overflow: auto; min-height: 0; }
.board { position: relative; cursor: crosshair; overflow: hidden; }
.row { display: flex; }
.row span { width: 32px; height: 32px; background: #537b47; border: 1px solid #ffffff26; }
.row .water { background: #256d9d; }
.marker {
  position: absolute;
  transform: translate(-50%, -50%);
  border: 2px solid #333;
  overflow: hidden;
  font-size: 10px;
  color: white;
}
</style>
