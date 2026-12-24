<template>
  <div class="game-object" :class="{ selected, targeted, unit, flat: !model }" :title="type.name" :style="style"
    @mousedown.left.stop="emit('select', $event)">
    <svg v-if="model" class="model" width="2" height="2" viewBox="-1 -1 2 2"
      :style="{ transform: inverse }" stroke-linejoin="round" stroke-linecap="round">
      <UnitModel v-if="unit" :kind="object.type" :direction="direction" :color="groupColor" />
      <SceneryModel v-else :kind="object.type" :color="groupColor" />
    </svg>
    <div v-if="showHealth" class="combat" :style="{ transform: inverse }">
      <div class="health" :style="{ bottom: barHeight + 'px' }">
        <div :style="{ width: healthPercent + '%' }" />
        <span v-if="damage" :key="object.health" @animationend="damage = 0">−{{ damage }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { projection } from '@/game/coords'
import { UNIT_TYPES } from '@/game/config'
import type { Direction, StaticObject, ObjectType } from '@/game/types'
import UnitModel from './UnitModel.vue'
import SceneryModel from './SceneryModel.vue'

const props = defineProps<{
  object: StaticObject
  type: ObjectType
  selected: boolean
  targeted?: boolean
  groupColor?: string
  direction?: Direction
}>()

const emit = defineEmits<{ select: [event: MouseEvent] }>()
const inverse = projection.inverse().toString()
const unit = computed(() => Boolean(UNIT_TYPES[props.object.type]))
const model = computed(() => unit.value || ['house', 'castle', 'tree'].includes(props.object.type))
const healthPercent = computed(() => props.type.maxHealth && props.object.health !== undefined
  ? 100 * props.object.health / props.type.maxHealth : 100)
const showHealth = computed(() => props.type.maxHealth && (props.targeted || props.selected || healthPercent.value < 100))
const barHeight = computed(() => unit.value ? 54 : props.type.height / 2 + (model.value ? 54 : 10))
const damage = ref(0)
watch(() => props.object.health, (current, previous) => {
  if (current !== undefined && previous !== undefined && current < previous) damage.value = previous - current
})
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

.targeted {
  outline: 3px dashed #ff584a;
  outline-offset: 4px;
}

.combat {
  position: absolute;
  top: 50%;
  left: 50%;
  pointer-events: none;
}

.health {
  position: absolute;
  left: -24px;
  width: 48px;
  height: 7px;
  border: 1px solid #151c17;
  background: #612622;
}

.health div { height: 100%; background: #83ea78; }
.health span {
  position: absolute;
  bottom: 5px;
  width: 100%;
  text-align: center;
  font-weight: bold;
  color: #ffb59f;
  text-shadow: 0 1px 3px #000;
  animation: damage 1s ease-out forwards;
}

@keyframes damage {
  to { transform: translateY(-20px); opacity: 0; }
}
</style>
