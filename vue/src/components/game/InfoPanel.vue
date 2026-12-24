<template>
  <div>
    <template v-if="selectedUnits.length > 1">
      <div class="name">Выбрано юнитов: {{ selectedUnits.length }}</div>
      <div v-for="item in selectedUnits" :key="item.id">
        {{ UNIT_TYPES[item.type].name }} #{{ item.id }} ({{ item.health }} / {{ UNIT_TYPES[item.type].maxHealth }})
      </div>
      <button @click="store.dispatch('game/destroySelectedUnit')">Самоуничтожение</button>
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
        <div>Дальность атаки: {{ unitType?.attackRange }} пикс.</div>
        <div>Скорость передвижения: {{ unitSpeed }}</div>
        <div>Интервал атаки: {{ unitType?.attackSpeed }} с</div>
        <div>{{ unitAction }}</div>
      </template>
      <button v-if="unit && owned" @click="store.dispatch('game/destroySelectedUnit')">Самоуничтожение</button>
      <button
          v-for="type in owned ? selectedType?.spawnTypes : []"
          :key="type"
          type="button"
          @click="store.dispatch('game/spawnUnit', type)"
          >
        Создать: {{UNIT_TYPES[type].name}}
      </button>
    </template>
    <template v-else>
      <div>ЛКМ — выбрать</div>
      <div>Shift + ЛКМ — добавить к выделению</div>
      <div>ПКМ по карте — идти, по противнику — атаковать</div>
      <div>Курсор к краю экрана — камера</div>
      <div>Зажать колёсико — двигать камеру</div>
      <div>Прокрутить колёсико — изменить масштаб</div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useStore } from 'vuex'
import {OBJECT_TYPES, UNIT_TYPES} from '@/game/config'
import type { StaticObject, Unit } from '@/game/types'

const store = useStore()
const selected = computed<Unit | StaticObject | undefined>(() => store.getters['game/selected'])
const owned = computed(() => selected.value?.groupId === store.state.game.activeNationId)
const unit = computed<Unit | undefined>(() => store.getters['game/selectedUnit'])
const selectedUnits = computed<Unit[]>(() => store.getters['game/selectedUnits'])
const typeName = computed(() => {
  if (unit.value) return UNIT_TYPES[unit.value.type].name
  if (selected.value) return OBJECT_TYPES[selected.value.type].name
})
const group = computed(() => store.getters['game/group'](selected.value?.groupId))
const unitSpeed = computed(() => unit.value && UNIT_TYPES[unit.value.type].speedPxPerSecond)
const unitAction = computed(() => {
  const command = store.getters['game/selectedCommand']
  if (command?.type === 'deliver') return 'Доставляет груз'
  if (command?.type === 'attack') return command.destination ? 'Преследует цель' : 'Атакует'
  return command ? 'Движется' : 'Стоит'
})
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
.name {
  font-weight: bold;
}
</style>
