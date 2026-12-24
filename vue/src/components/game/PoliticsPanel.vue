<template>
  <details v-if="active" class="politics">
    <summary>Политика · {{ active.name }} · сила {{ strengths[active.id] }}</summary>
    <p>Сила — сумма урона живых юнитов за удар. Более сильная нация откажет, если у неё нет ещё более сильного врага среди других наций. При равной силе союз принимается.</p>
    <div v-for="nation in others" :key="nation.id" class="nation">
      <div>
        <span class="dot" :style="{ background: nation.color }" />
        <strong>{{ nation.name }}</strong> · сила {{ strengths[nation.id] }} ·
        {{ game.relations[active.id][nation.id] === 'ally' ? 'Союзник' : 'Враг' }}
      </div>
      <button v-if="game.relations[active.id][nation.id] === 'ally'"
        :disabled="game.status !== 'running'" @click="declareRivalry(nation)">
        Объявить соперничество
      </button>
      <button v-else :disabled="game.status !== 'running'" @click="proposeAlliance(nation)">
        Предложить союз
      </button>
    </div>
    <p v-if="!others.length">Других наций нет.</p>
    <div role="status">{{ message }}</div>
  </details>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useStore } from 'vuex'
import type { GameState } from '@/store/game'
import type { Nation } from '@/game/types'

const store = useStore<{ game: GameState }>()
const game = computed(() => store.state.game)
const active = computed<Nation | undefined>(() => store.getters['game/activeNation'])
const strengths = computed<Record<number, number>>(() => store.getters['game/nationStrengths'])
const others = computed(() => game.value.nations.filter(nation => nation.id !== game.value.activeNationId))
const message = ref('')
watch(active, () => { message.value = '' })

function declareRivalry(nation: Nation) {
  store.dispatch('game/declareRivalry', nation.id)
  message.value = `Соперничество с нацией «${nation.name}» объявлено.`
}

async function proposeAlliance(nation: Nation) {
  const decision = await store.dispatch('game/proposeAlliance', nation.id)
  if (decision === 'refused') message.value = `«${nation.name}» сильнее вас и отклонила предложение.`
  if (decision === 'accepted') message.value = `«${nation.name}» приняла предложение союза.`
  if (decision === 'threatened') message.value = `«${nation.name}» согласилась на союз из-за угрозы более сильного врага.`
}
</script>

<style scoped>
.politics {
  margin-top: 8px;
  max-width: 420px;
}

summary {
  cursor: pointer;
  font-weight: bold;
}

.nation {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 0;
  border-top: 1px solid #ffffff40;
}

.dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
</style>
