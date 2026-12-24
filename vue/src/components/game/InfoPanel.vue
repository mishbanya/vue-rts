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
        <div v-if="unit.type === 'worker'">Груз: {{ Object.values(unit.cargo ?? {}).reduce((sum, amount) => sum + (amount ?? 0), 0) }} / {{ unit.cargoCapacity ?? 10 }}</div>
        <ResourceList v-if="unit.type === 'worker'" :values="unit.cargo" />
        <div v-if="unit.type === 'worker'">Ресурсы нации пополняются после разгрузки на складе.</div>
        <div v-if="owned">{{ game.usedUnitIds.includes(unit.id) ? 'Приказ в этом ходу уже выдан' : 'Можно отдать приказ' }}</div>
      </template>
      <div v-if="selectedStock !== undefined">Остаток: {{ selectedStock }}</div>
      <button v-if="unit && owned" @click="store.dispatch('game/destroySelectedUnit')">Самоуничтожение</button>
      <div v-for="offer in offers" :key="offer.type">
        <div>Стоимость найма — <ResourceList :values="UNIT_TYPES[offer.type].cost!" /></div>
        <button :disabled="!!offer.error" @click="store.dispatch('game/spawnUnit', offer.type)">
          Нанять · {{ UNIT_TYPES[offer.type].name }}
        </button>
        <p v-if="offer.error" role="status" class="warning">{{ offer.error }}</p>
      </div>
      <div v-if="owned && selected.type === 'market'">
        <p v-if="marketError" role="status" class="warning">{{ marketError }}</p>
        <MarketPanel v-else :key="selected.id" />
      </div>
      <p v-if="owned && selected.type === 'warehouse'">Сюда рабочие доставляют ресурсы нации.</p>
    </template>
    <template v-else>
      <div>ЛКМ — выбрать</div>
      <div>Shift + ЛКМ — добавить к выделению</div>
      <div>ПКМ по карте — идти, по противнику — атаковать</div>
      <div>ПКМ по дереву или залежи — добывать рабочим</div>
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
import { buildingActionError, recruitment } from '@/game/economy'
import type { GameState } from '@/store/game'
import type { StaticObject, Unit } from '@/game/types'
import MarketPanel from './MarketPanel.vue'
import ResourceList from './ResourceList.vue'

const store = useStore<{ game: GameState }>()
const game = computed(() => store.state.game)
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
  if (command?.type === 'gather') {
    if (command.phase === 'warehouse') return 'Несёт ресурсы на склад'
    return command.phase === 'harvest' ? 'Добывает ресурсы' : 'Идёт к источнику'
  }
  if (command?.type === 'attack') {
    if (command.destination) return 'Преследует цель'
    const cooldown = unit.value?.cooldown
    return cooldown ? `Атакует · до удара ${Math.ceil(cooldown)} с` : 'Атакует'
  }
  return command ? 'Движется' : 'Стоит'
})
const unitType = computed(() => unit.value && UNIT_TYPES[unit.value.type])
const offers = computed(() => {
  const building = selected.value
  if (!building || !owned.value || unit.value) return []
  return (OBJECT_TYPES[building.type].spawnTypes ?? []).map(type => ({
    type, error: recruitment(game.value, building, type).error,
  }))
})
const marketError = computed(() => selected.value && buildingActionError(game.value, selected.value))
const currentHealth = computed(() => selected.value?.health)
const selectedStock = computed(() => selected.value && 'stock' in selected.value ? selected.value.stock : undefined)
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
