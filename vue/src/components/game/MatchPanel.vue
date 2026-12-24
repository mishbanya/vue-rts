<template>
  <section>
    <div v-if="game.status !== 'finished'">
      <strong>{{ game.name }}</strong> · {{ victoryModes[game.victory.mode] }}
      <span v-if="game.victory.mode === 'economy'"> · Цель {{ game.victory.gold }} золота</span>
      <button @click="store.dispatch('game/togglePause')">
        {{ game.status === 'paused' ? 'Продолжить' : 'Пауза' }}
      </button>
    </div>
    <form @submit.prevent="store.dispatch('game/startScenario', scenarios.find(item => item.id === selected))">
      <label>Сценарий
        <select v-model="selected">
          <option v-for="item in scenarios" :key="item.id" :value="item.id">{{ item.name }}</option>
        </select>
      </label>
      <button>Начать заново</button>
    </form>
    <SaveSlots />
    <RouterLink to="/editor">Редактор карты</RouterLink>
    <div v-if="error" role="alert">{{ error }}</div>
  </section>
</template>

<script setup lang="ts">
import SaveSlots from './SaveSlots.vue'
import { computed, ref, watch } from 'vue'
import { useStore } from 'vuex'
import { savedScenarios } from '@/game/library'
import { economyScenario, standardScenario, victoryModes } from '@/game/scenario'
import type { GameState } from '@/store/game'

const store = useStore<{ game: GameState }>()
const game = computed(() => store.state.game)
const scenarios = [standardScenario, economyScenario]
const error = ref('')
try {
  scenarios.push(...savedScenarios())
} catch {
  error.value = 'Не удалось прочитать сохранённые сценарии.'
}
const selected = ref('')
watch(() => game.value.id, id => {
  selected.value = scenarios.some(item => item.id === id) ? id : standardScenario.id
}, { immediate: true })
</script>

<style scoped>
select { max-width: min(175px, 100%); }
</style>
