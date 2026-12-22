<template>
  <div class="game-page">
    <GameField />
    <div class="panel panel--top">
      <MatchPanel />
      <BuildPanel />
      <PoliticsPanel />
    </div>
    <InfoPanel class="panel panel--bottom" />
  </div>
</template>

<script setup lang="ts">
import PoliticsPanel from '../game/PoliticsPanel.vue'
import MatchPanel from '../game/MatchPanel.vue'
import GameField from '../game/GameField.vue'
import BuildPanel from '../game/BuildPanel.vue'
import InfoPanel from '../game/InfoPanel.vue'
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

.panel--bottom {
  bottom: var(--panel-inset);
}
</style>
