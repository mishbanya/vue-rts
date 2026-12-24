<template>
  <span class="resources">
    <span v-for="key in resourceKeys" :key="key">{{ resources[key] }}: {{ values?.[key] ?? 0 }}</span>
  </span>
</template>

<script setup lang="ts">
import { resources, resourceKeys } from '@/game/scenario'
import type { Cost } from '@/game/types'
defineProps<{ values?: Cost }>()
</script>

<style scoped>
.resources { display: inline-flex; flex-wrap: wrap; gap: 4px 10px; }
</style>
