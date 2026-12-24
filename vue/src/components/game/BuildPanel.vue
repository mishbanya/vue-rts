<template>
  <section aria-labelledby="build-panel-title">
    <h2 id="build-panel-title">Строительство</h2>
    <form v-if="!game.buildPlan" class="build-controls" @submit.prevent="store.dispatch('game/startBuilding', { type: buildingType, groupId: game.activeNationId })">
      <label>Здание
        <select v-model="buildingType">
          <option v-for="[key, type] in buildings" :key="key" :value="key">{{ type.name }} ({{ type.width / game.map.cell }}×{{ type.height / game.map.cell }})</option>
        </select>
      </label>
      <span>{{ store.getters['game/activeNation']?.name }}</span>
      <button type="submit" :disabled="!!error">Строить</button>
    </form>
    <template v-else>
      <div>{{ OBJECT_TYPES[game.buildPlan.type].name }} · {{ store.getters['game/group'](game.buildPlan.groupId)?.name }}</div>
      <div>ЛКМ по карте — выбрать начальную клетку основания.</div>
      <button type="button" @click="store.dispatch('game/select', null)">Отмена</button>
    </template>
    <div v-if="cost">Стоимость — <ResourceList :values="cost" /></div>
    <div v-if="error" class="warning" role="status">{{ error }}</div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useStore } from 'vuex'
import { OBJECT_TYPES } from '@/game/config'
import { shortage } from '@/game/economy'
import ResourceList from './ResourceList.vue'
import type { GameState } from '@/store/game'

const store = useStore<{ game: GameState }>()
const game = computed(() => store.state.game)
const buildings = Object.entries(OBJECT_TYPES).filter(([, type]) => type.cost)
const buildingType = ref(buildings[0][0])
const cost = computed(() => OBJECT_TYPES[game.value.buildPlan?.type ?? buildingType.value].cost)
const error = computed(() => cost.value ? shortage(game.value.balances[game.value.activeNationId], cost.value) : '')
</script>

<style scoped>
h2 {
  font-size: inherit;
  font-weight: bold;
  margin: 0 0 6px;
}

.build-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
</style>
