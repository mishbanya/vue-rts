<template>
  <form @submit.prevent="trade">
    <h3>Обмен ресурсов</h3>
    <label>Отдать
      <select v-model="from">
        <option v-for="key in resourceKeys" :key="key" :value="key">{{ resources[key] }}</option>
      </select>
    </label>
    <label>Получить
      <select v-model="to">
        <option v-for="key in resourceKeys" :key="key" :value="key">{{ resources[key] }}</option>
      </select>
    </label>
    <label>Количество <input v-model.number="amount" type="number" min="1" step="1" /></label>
    <p v-if="quote.error" role="status">{{ quote.error }}</p>
    <p v-else>Расход: {{ amount }} {{ resources[from] }} · комиссия: {{ amount - quote.income }} · поступит: {{ quote.income }} {{ resources[to] }}</p>
    <button type="submit" :disabled="!!quote.error">Обменять</button>
  </form>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useStore } from 'vuex'
import { quoteTrade } from '@/game/economy'
import { resources, resourceKeys } from '@/game/scenario'
import type { Resource } from '@/game/types'
import type { GameState } from '@/store/game'
const store = useStore<{ game: GameState }>()
const from = ref<Resource>('wood')
const to = ref<Resource>('gold')
const amount = ref(10)
const tradePayload = computed(() => ({ from: from.value, to: to.value, amount: amount.value }))
const quote = computed(() => quoteTrade(store.state.game.balances[store.state.game.activeNationId], tradePayload.value))
function trade() { if (!quote.value.error) store.dispatch('game/trade', tradePayload.value) }
</script>

<style scoped>
form { display: grid; gap: 6px; }
h3, p { margin: 4px 0; }
label { display: flex; justify-content: space-between; gap: 8px; }
</style>
