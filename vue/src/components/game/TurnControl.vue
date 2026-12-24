<template>
  <section class="turn-control">
    <button class="turn-button" type="button" @click="store.dispatch('game/endTurn')" aria-label="Передать ход">➜</button>
    <div>
      <strong>Ход {{ game.turnNumber }}</strong>
      <div><span class="nation-dot" :style="{ background: nation?.color }" /> {{ nation?.name ?? 'Нация' }}</div>
      <small>Разведано: {{ game.visibility[game.activeNationId]?.explored.length ?? 0 }} / {{ game.map.terrain.length * game.map.terrain[0].length }} клеток</small>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useStore } from 'vuex'
import type { GameState } from '@/store/game'
const store = useStore<{ game: GameState }>()
const game = computed(() => store.state.game)
const nation = computed(() => game.value.nations.find(item => item.id === game.value.activeNationId))
</script>

<style scoped>
.turn-control { display: flex; align-items: center; gap: 12px; }
.turn-button { width: 68px; height: 68px; border-radius: 50%; border: 3px solid #d5bd71; background: #654b24; color: white; font-size: 30px; cursor: pointer; }
.turn-button:hover { background: #80602e; }
.nation-dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; }
</style>
