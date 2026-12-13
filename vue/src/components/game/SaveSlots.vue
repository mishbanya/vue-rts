<template>
  <div>
    <label>Слот
      <select v-model="slot" @change="message = ''">
        <option v-for="id in slots" :key="id" :value="id">{{ id }}</option>
      </select>
    </label>
    <button @click="apply('saveMatch')">Сохранить матч</button>
    <button @click="apply('loadMatch')">Загрузить матч</button>
    <div role="status">{{ message }}</div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useStore } from 'vuex'
import { slots } from '@/game/saves'

const store = useStore()
const slot = ref(1)
const message = ref('')

async function apply(action: 'saveMatch' | 'loadMatch') {
  try {
    await store.dispatch('game/' + action, slot.value)
    message.value = action === 'saveMatch' ? 'Матч сохранён.' : 'Матч загружен.'
  } catch (error) {
    message.value = error instanceof Error ? error.message : 'Хранилище недоступно.'
  }
}
</script>
