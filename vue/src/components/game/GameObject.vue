<template>
  <div class="game-object" :class="{ selected, unit, flat: !model }" :title="type.name" :style="style"
    @mousedown.left.stop="emit('select', $event)">
    <svg v-if="model" class="model" width="2" height="2" viewBox="-1 -1 2 2"
      :style="{ transform: inverse }" stroke-linejoin="round" stroke-linecap="round">
      <UnitModel v-if="unit" :kind="object.type" :direction="direction" :color="groupColor" />
      <SceneryModel v-else :kind="object.type" :color="groupColor" />
    </svg>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { projection } from '@/game/coords'
import { UNIT_TYPES } from '@/game/config'
import type { Direction, GameObject, ObjectType } from '@/game/types'
import UnitModel from './UnitModel.vue'
import SceneryModel from './SceneryModel.vue'

const props = defineProps<{
  object: GameObject
  type: ObjectType
  selected: boolean
  groupColor?: string
  direction?: Direction
}>()

const emit = defineEmits<{ select: [event: MouseEvent] }>()
const inverse = projection.inverse().toString()
const unit = computed(() => Boolean(UNIT_TYPES[props.object.type]))
const model = computed(() => unit.value || ['house', 'castle', 'tree'].includes(props.object.type))
const style = computed(() => {
  const { x, y } = props.object.position
  const layer = (unit.value ? 2 : 0) + (props.selected ? 1 : 0)
  return {
    left: x - props.type.width / 2 + 'px',
    top: y - props.type.height / 2 + 'px',
    width: props.type.width + 'px',
    height: props.type.height + 'px',
    background: model.value ? undefined : props.type.color,
    color: props.groupColor ?? '#253421',
    zIndex: 10000 + layer * 20000 + Math.round(x + y),
  }
})
</script>

<style scoped>
.game-object {
  position: absolute;
  cursor: pointer;
  background: #16201455;
  box-shadow: 0 0 0 2px currentColor, 0 0 0 3px #162018;
}

.unit {
  border-radius: 50%;
}

.flat {
  border: 2px solid #172119;
}

.model {
  position: absolute;
  left: calc(50% - 1px);
  top: calc(50% - 1px);
  overflow: visible;
  pointer-events: visiblePainted;
}

.selected {
  box-shadow: 0 0 0 3px currentColor, 0 0 0 5px #142019, 0 0 0 8px white, 0 0 0 10px #142019;
}
</style>
