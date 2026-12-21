<template>
  <div
      class="game-object"
      :class="{ selected }"
      :title="type.name"
      :style="style"
      @mousedown.left.stop="(event) => pushEmit(event)"/>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { GameObject, ObjectType } from '@/game/types'

// общий компонент для статичных объектов и юнитов
const props = defineProps<{
  object: GameObject
  type: ObjectType
  selected: boolean
  groupColor?: string
}>()

// событие для родителя (GameField): если на объект кликнули, его надо выбрать
const emit = defineEmits<{ select: [event: MouseEvent] }>()
const pushEmit = (event: MouseEvent) => emit('select', event)

// стили, которые зависят от данных объекта (координаты, размер, цвет), поэтому тут, а не в <style>
// пересчитывается, когда объект двигается
const style = computed(() => {
  // position - центр объекта, поэтому вычитаем половину размера
  const center = props.object.position
  return {
    left: center.x - props.type.width / 2 + 'px',
    top: center.y - props.type.height / 2 + 'px',
    width: props.type.width + 'px',
    height: props.type.height + 'px',
    background: props.type.color,
    boxShadow: props.groupColor
        ? `0 0 0 3px ${props.groupColor}`
        : undefined,
  }
})

</script>

<style scoped lang="scss">
.game-object {
  position: absolute;
  border: 2px solid rgba(0, 0, 0, 1);
  cursor: pointer;
}

.selected {
  border-color: #fff;
}
</style>
