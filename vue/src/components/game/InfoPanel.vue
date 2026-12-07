<template>
  <div class="info-panel">
    <template v-if="selectedUnits.length > 1">
      <div class="name">Выбрано юнитов: {{ selectedUnits.length }}</div>
      <div v-for="item in selectedUnits" :key="item.id">
        {{ UNIT_TYPES[item.type].name }} #{{ item.id }} ({{ item.health }} / {{ UNIT_TYPES[item.type].maxHealth }})
      </div>
      <button @click="store.commit('game/destroySelectedUnit')">Самоуничтожение</button>
    </template>
    <template v-else-if="selected">
      <div class="name">{{ typeName }}</div>
      <div v-if="group" class="group">
        <span class="group-dot" :style="{ background: group.color }" />
        {{ group.name }}
      </div>
      <div>ID: {{ selected.id }}</div>
      <div>Координаты: {{ Math.round(selected.position.x) }}, {{ Math.round(selected.position.y) }}</div>
      <div v-if="currentHealth !== undefined && maxHealth !== undefined">
        Здоровье: {{ currentHealth }} / {{ maxHealth }}
      </div>
      <template v-if="unit">
        <div>Урон: {{ unitType?.damage }}</div>
        <div>Скорость передвижения: {{ unitSpeed }}</div>
        <div>Интервал атаки: {{ unitType?.attackSpeed }}</div>
        <div>{{ unitAction }}</div>
      </template>
      <button v-if="unit" @click="store.commit('game/destroySelectedUnit')">Самоуничтожение</button>
      <button
          v-for="type in selectedType?.spawnTypes"
          :key="type"
          type="button"
          @click="store.commit('game/spawnUnit', type)"
          >
        Создать: {{UNIT_TYPES[type].name}}
      </button>
    </template>
    <template v-else>
      <div>ЛКМ — выбрать</div>
      <div>Shift + ЛКМ — добавить к выделению</div>
      <div>ПКМ — идти</div>
      <div>Курсор к краю экрана — камера</div>
      <div>Зажать колёсико — двигать камеру</div>
      <div>Прокрутить колёсико — изменить масштаб</div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useStore } from 'vuex'
import {getGroup, OBJECT_TYPES, UNIT_TYPES} from '@/game/config'
import type { StaticObject, Unit } from '@/game/types'

const store = useStore()
const selected = computed<Unit | StaticObject | undefined>(() => store.getters['game/selected'])
const unit = computed<Unit | undefined>(() => store.getters['game/selectedUnit'])
const selectedUnits = computed<Unit[]>(() => store.getters['game/selectedUnits'])
const typeName = computed(() => {
  if (unit.value) return UNIT_TYPES[unit.value.type].name
  if (selected.value) return OBJECT_TYPES[selected.value.type].name
})
const group = computed(() => getGroup(selected.value?.groupId))
const unitSpeed = computed(() => unit.value && UNIT_TYPES[unit.value.type].speedPxPerSecond)
const unitAction = computed(() => store.getters['game/selectedCommand'] ? 'Движется' : 'Стоит')
const unitType = computed(() => unit.value && UNIT_TYPES[unit.value.type])
const selectedType = computed(() => unitType.value ?? (selected.value && OBJECT_TYPES[selected.value.type]))
const currentHealth = computed(() => selected.value?.health)
const maxHealth = computed(() =>
    unitType.value?.maxHealth ??
    (selected.value
        ? OBJECT_TYPES[selected.value.type]?.maxHealth
        : undefined)
)
</script>

<style scoped lang="scss">
.info-panel {
  position: absolute;
  left: 30px;
  bottom: 30px;
  min-width: 200px;
  padding: 10px 14px;
  background: rgba(0, 0, 0, 0.7);
  color: #fff;
  border-radius: 6px;
  pointer-events: auto;
}

.name {
  font-weight: bold;
}
</style>