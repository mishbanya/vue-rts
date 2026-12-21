<template>
  <section>
    <h2>Матч завершён</h2>
    <p v-if="winner">Победитель: {{ winner.name }}</p>
    <p v-else>Ничья</p>
    <table>
      <thead><tr><th>Нация</th><th>Собрано</th><th>Персонажей</th><th>Зданий</th></tr></thead>
      <tbody>
        <tr v-for="nation in game.nations" :key="nation.id">
          <td>{{ nation.name }}</td>
          <td><ResourceList :values="game.statistics[nation.id]?.collected" /></td>
          <td>{{ game.statistics[nation.id]?.unitsDestroyed ?? 0 }}</td>
          <td>{{ game.statistics[nation.id]?.buildingsDestroyed ?? 0 }}</td>
        </tr>
      </tbody>
    </table>
    <button type="button" @click="store.dispatch('game/reset')">Новый матч</button>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useStore } from 'vuex'
import type { GameState } from '@/store/game'
import ResourceList from './ResourceList.vue'
const store = useStore<{ game: GameState }>()
const game = computed(() => store.state.game)
const winner = computed(() => game.value.nations.find(nation => nation.id === game.value.winnerId))
</script>

<style scoped>
h2 { margin-top: 0; }
table { border-collapse: collapse; margin-bottom: 12px; }
th, td { padding: 5px 8px; border: 1px solid #777; text-align: left; }
</style>
