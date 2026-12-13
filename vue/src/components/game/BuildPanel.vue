<template>
  <section aria-labelledby="build-panel-title">
    <h2 id="build-panel-title">Строительство</h2>
    <form v-if="!game.buildPlan" class="build-controls" @submit.prevent="startBuilding">
      <label>Здание
        <select v-model="buildingType">
          <option v-for="[key, type] in buildings" :key="key" :value="key">{{ type.name }}</option>
        </select>
      </label>
      <label>Группа
        <select v-model="groupId">
          <option
              v-for="group in game.nations"
              :key="group.id"
              :value="group.id">
            {{ group.name }}
          </option>
        </select>
      </label>
      <button type="submit">Строить</button>
    </form>
    <template v-else>
      <div>{{ OBJECT_TYPES[game.buildPlan.type].name }} · {{ store.getters['game/group'](game.buildPlan.groupId)?.name }}</div>
      <div>ЛКМ по карте — выбрать начальную клетку основания.</div>
      <button type="button" @click="store.dispatch('game/select', null)">Отмена</button>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useStore } from 'vuex'
import { OBJECT_TYPES } from '@/game/config'
import type { GameState } from '@/store/game'

const store = useStore<{ game: GameState }>()
const game = computed(() => store.state.game)
const buildings = Object.entries(OBJECT_TYPES).filter(([, type]) => type.spawnTypes)
const buildingType = ref(buildings[0][0])
const groupId = ref(game.value.playerId)
watch(() => game.value.nations, () => { groupId.value = game.value.playerId })
const startBuilding = () => store.dispatch('game/startBuilding', { type: buildingType.value, groupId: groupId.value })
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
