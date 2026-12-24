<template>
  <div class="statistics">
    <table>
      <caption>Итоги по нациям</caption>
      <thead>
        <tr>
          <th rowspan="2" scope="col">Нация</th>
          <th :colspan="Object.keys(resources).length" scope="colgroup">Доставлено на склад</th>
          <th colspan="2" scope="colgroup">Уничтожено</th>
        </tr>
        <tr>
          <th v-for="(label, key) in resources" :key="key" scope="col">{{ label }}</th>
          <th scope="col">Юнитов</th>
          <th scope="col">Зданий</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.nation.id">
          <th scope="row">
            <span :style="{ background: row.nation.color }" />
            {{ row.nation.name }}
          </th>
          <td v-for="(_, key) in resources" :key="key">{{ row.collected[key] }}</td>
          <td>{{ row.unitsDestroyed }}</td>
          <td>{{ row.buildingsDestroyed }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useStore } from 'vuex'
import { resources } from '@/game/scenario'
import type { statisticsRows } from '@/game/statistics'

const store = useStore()
const rows = computed<ReturnType<typeof statisticsRows>>(() => store.getters['game/statisticsRows'])
</script>

<style scoped>
.statistics {
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}

caption, th, td {
  padding: 5px 8px;
}

th, td {
  border: 1px solid #ffffff40;
  white-space: nowrap;
}

thead {
  background: #ffffff14;
}

tbody th {
  text-align: left;
}

td {
  text-align: right;
}

span {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
</style>
