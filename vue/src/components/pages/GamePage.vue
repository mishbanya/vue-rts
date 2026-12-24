<template>
  <div class="game-page">
    <GameField />
    <div class="panel panel--top">
      <MatchPanel />
      <BuildPanel />
      <PoliticsPanel />
    </div>
    <details class="panel panel--statistics" :open="store.state.game.status === 'finished'">
      <summary>Статистика сеанса</summary>
      <MatchStatistics />
    </details>
    <InfoPanel class="panel panel--bottom" />
  </div>
</template>

<script setup lang="ts">
import { useStore } from 'vuex'
import type { GameState } from '@/store/game'
import MatchStatistics from '../game/MatchStatistics.vue'
import PoliticsPanel from '../game/PoliticsPanel.vue'
import MatchPanel from '../game/MatchPanel.vue'
import GameField from '../game/GameField.vue'
import BuildPanel from '../game/BuildPanel.vue'
import InfoPanel from '../game/InfoPanel.vue'

const store = useStore<{ game: GameState }>()
</script>

<style scoped>
.game-page {
  --panel-inset: 30px;
  position: fixed;
  inset: 0;
}

.panel {
  position: absolute;
  left: var(--panel-inset);
  min-width: min(200px, 100%);
  margin: 0;
  z-index: 1;
  max-width: calc(100% - 2 * var(--panel-inset));
  max-height: calc(50% - var(--panel-inset) - 6px);
  overflow: auto;
  padding: 10px 14px;
  background: rgba(0, 0, 0, 0.7);
  color: #fff;
  border-radius: 6px;
}

.panel--top {
  top: var(--panel-inset);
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
  bottom: var(--panel-inset);
}
</style>
