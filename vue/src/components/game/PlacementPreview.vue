<template>
  <div class="placement-preview" :class="{ blocked: !placement.valid }" :style="style" aria-hidden="true" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ObjectType, Point } from '@/game/types'

const props = defineProps<{
  placement: { position: Point; size: ObjectType; valid: boolean }
  scale?: number
  origin?: Point
}>()
const style = computed(() => {
  const { position, size } = props.placement
  const scale = props.scale ?? 1
  return {
    left: (position.x - size.width / 2 + (props.origin?.x ?? 0)) * scale + 'px',
    top: (position.y - size.height / 2 + (props.origin?.y ?? 0)) * scale + 'px',
    width: size.width * scale + 'px',
    height: size.height * scale + 'px',
  }
})
</script>

<style scoped>
.placement-preview {
  position: absolute;
  pointer-events: none;
  border: 3px solid #82ff93;
  box-shadow: 0 0 0 1px #142019, 0 0 8px #82ff93;
  background: rgb(66 225 90 / 25%);
  z-index: 100000;
}
.blocked {
  border: 3px dashed #ff7676;
  box-shadow: 0 0 0 1px #381212, 0 0 8px #ff7676;
  background: rgb(255 60 60 / 25%);
}
</style>
