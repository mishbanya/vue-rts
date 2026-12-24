<template>
  <div class="game-page">
    <GameField />
    <MatchResults v-if="game.status === 'finished'" class="panel panel--results" />
    <template v-else>
      <div class="panel panel--top">
        <MatchPanel />
        <div><ResourceList :values="game.balances[game.activeNationId]" aria-label="Ресурсы текущей нации" /></div>
        <div v-if="paused" role="status">Игра на паузе</div>
        <BuildPanel v-show="!paused" />
        <PoliticsPanel v-show="!paused" />
      </div>
      <TurnControl v-show="!paused" class="panel panel--turn" />
      <InfoPanel v-show="!paused" class="panel panel--bottom" />
    </template>
    <details v-if="game.status !== 'finished'" class="panel panel--statistics">
      <summary>Статистика сеанса</summary>
      <MatchStatistics />
    </details>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useStore } from 'vuex'
import type { GameState } from '@/store/game'
import MatchStatistics from '../game/MatchStatistics.vue'
import PoliticsPanel from '../game/PoliticsPanel.vue'
import MatchPanel from '../game/MatchPanel.vue'
import MatchResults from '../game/MatchResults.vue'
import GameField from '../game/GameField.vue'
import BuildPanel from '../game/BuildPanel.vue'
import InfoPanel from '../game/InfoPanel.vue'
import TurnControl from '../game/TurnControl.vue'
import ResourceList from '../game/ResourceList.vue'

const store = useStore<{ game: GameState }>()
const game = computed(() => store.state.game)
const paused = computed(() => game.value.status === 'paused')
</script>

<style scoped>
.game-page {
  --panel-inset: 30px;
  position: fixed;
  inset: 0;
}

.panel {
  position: absolute;
  z-index: 1;
  max-width: min(410px, 100% - 2 * var(--panel-inset));
  max-height: calc(50% - var(--panel-inset) - 6px);
  overflow: auto;
  overflow-wrap: anywhere;
  padding: 10px 14px;
  background: rgba(0, 0, 0, 0.7);
  color: #fff;
  border-radius: 6px;
}

.panel--top {
  left: var(--panel-inset);
  top: var(--panel-inset);
}

.panel--turn {
  left: var(--panel-inset);
  bottom: var(--panel-inset);
  max-width: min(260px, 100% - 2 * var(--panel-inset));
}

.panel--statistics {
  top: var(--panel-inset);
  left: auto;
  right: var(--panel-inset);
  min-width: 0;
  background: rgba(0, 0, 0, 0.88);
}

.panel--statistics summary {
  cursor: pointer;
  font-weight: bold;
}

@media (max-width: 900px) {
  .panel--statistics {
    top: auto;
    bottom: var(--panel-inset);
    z-index: 2;
  }
}

.panel--bottom {
  right: var(--panel-inset);
  bottom: var(--panel-inset);
  min-width: 200px;
}

.panel--results {
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: max-content;
  max-width: calc(100% - 2 * var(--panel-inset));
  max-height: calc(100% - 2 * var(--panel-inset));
}

.panel :deep(.group-dot) {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.panel :deep(.warning) { color: #ffbeaf; }

@media (max-width: 750px) {
  .game-page { --panel-inset: 10px; }
  .panel--turn { max-height: 110px; }
  .panel--bottom {
    bottom: 130px;
    max-height: calc(50% - 136px);
  }
}
</style>
