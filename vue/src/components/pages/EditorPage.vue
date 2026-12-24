<template>
  <main class="editor">
    <aside>
      <h1>Редактор карты</h1>
      <RouterLink to="/game">К игре</RouterLink>
      <form @submit.prevent="create">
        <label>Клеток на сторону <input v-model.number="side" type="number" min="1" max="128" required></label>
        <button>Создать карту</button>
      </form>
      <label v-if="library.length">Сохранённые сценарии
        <select :value="''" @change="open(library.find(s => s.id === ($event.target as HTMLSelectElement).value)!)">
          <option value="" disabled>Открыть…</option>
          <option v-for="item in library" :key="item.id" :value="item.id">{{ item.name }}</option>
        </select>
      </label>
      <form v-if="draft" @submit.prevent="save">
        <label>Название <input v-model.trim="draft.name" required></label>
        <label>Нация игрока
          <select v-model="draft.playerId">
            <option v-for="nation in draft.nations" :key="nation.id" :value="nation.id">{{ nation.name }}</option>
          </select>
        </label>
        <label>Победа
          <select v-model="draft.victory.mode">
            <option v-for="(label, mode) in victoryModes" :key="mode" :value="mode">{{ label }}</option>
          </select>
        </label>
        <label v-if="draft.victory.mode === 'economy'">Цель в золоте
          <input v-model.number="draft.victory.gold" type="number" min="1" required>
        </label>
        <fieldset>
          <legend>Нации и начальные ресурсы</legend>
          <label>Сторона
            <select v-model="owner">
              <option v-for="nation in draft.nations" :key="nation.id" :value="nation.id">{{ nation.name }}</option>
            </select>
          </label>
          <template v-if="nation">
            <label>Имя <input v-model.trim="nation.name" required></label>
            <label>Цвет <input v-model="nation.color" type="color"></label>
            <label v-for="(label, resource) in resources" :key="resource">{{ label }}
              <input v-model.number="draft.balances[owner][resource]" type="number" min="0" required>
            </label>
          </template>
          <button type="button" @click="addNation">Добавить нацию</button>
          <button type="button" :disabled="draft.nations.length === 1" @click="removeNation">Удалить нацию</button>
        </fieldset>
        <label>Кисть
          <select v-model="brush">
            <option value="land">Суша</option><option value="water">Вода</option><option value="erase">Удалить объект</option>
            <optgroup label="Персонажи">
              <option v-for="(type, key) in UNIT_TYPES" :key="key" :value="key">{{ type.name }}</option>
            </optgroup>
            <optgroup label="Объекты">
              <option v-for="(type, key) in OBJECT_TYPES" :key="key" :value="key">{{ type.name }}</option>
            </optgroup>
          </select>
        </label>
        <label v-if="OBJECT_TYPES[brush]?.resource">Запас источника
          <input v-model.number="stock" type="number" min="1" required>
        </label>
        <button>Сохранить</button>
        <button value="play">Сохранить и запустить</button>
      </form>
      <p role="status">{{ message }}</p>
    </aside>
    <EditorBoard v-if="draft" :scenario="draft" :brush="brush" :stock="stock"
      @paint="message = editCell(draft, $event, brush, owner, stock) ?? ''" />
  </main>
</template>

<script setup lang="ts">
import { computed, ref, toRaw } from 'vue'
import { useRouter } from 'vue-router'
import { useStore } from 'vuex'
import EditorBoard from '../game/EditorBoard.vue'
import { OBJECT_TYPES, UNIT_TYPES } from '@/game/config'
import { editCell } from '@/game/editor'
import { savedScenarios, saveScenario } from '@/game/library'
import { createScenario, emptyBalance, resources, victoryModes, type Scenario } from '@/game/scenario'

const router = useRouter()
const store = useStore()
const draft = ref<Scenario>()
const library = ref<Scenario[]>([])
const side = ref(24)
const owner = ref(1)
const brush = ref('land')
const stock = ref(100)
const message = ref('')
const nation = computed(() => draft.value?.nations.find(item => item.id === owner.value))
try {
  library.value = savedScenarios()
} catch {
  message.value = 'Не удалось прочитать сохранённые сценарии.'
}

function create() {
  open(createScenario(crypto.getRandomValues(new Uint32Array(4)).join('-'), side.value))
}

function open(scenario: Scenario) {
  draft.value = structuredClone(toRaw(scenario))
  owner.value = scenario.playerId
  side.value = scenario.map.terrain.length
  message.value = ''
}

function addNation() {
  const scenario = draft.value!
  owner.value = Math.max(...scenario.nations.map(item => item.id)) + 1
  scenario.nations.push({ id: owner.value, name: 'Нация ' + owner.value, color: '#5599cc' })
  scenario.balances[owner.value] = emptyBalance()
}

function removeNation() {
  const scenario = draft.value!
  if ([...scenario.units, ...scenario.objects].some(entity => entity.groupId === owner.value)) {
    message.value = 'Сначала удалите объекты и персонажей этой нации.'
    return
  }
  scenario.nations = scenario.nations.filter(item => item.id !== owner.value)
  delete scenario.balances[owner.value]
  if (scenario.playerId === owner.value) scenario.playerId = scenario.nations[0].id
  owner.value = scenario.playerId
  message.value = ''
}

async function save(event: SubmitEvent) {
  const scenario = draft.value!
  if (!scenario.name || scenario.nations.some(item => !item.name ||
      Object.values(scenario.balances[item.id]).some(value => !Number.isSafeInteger(value) || value < 0))) {
    message.value = 'Проверьте название сценария, имена наций и начальные ресурсы.'
    return
  }
  try {
    saveScenario(scenario)
    library.value = savedScenarios()
    message.value = 'Сценарий сохранён.'
  } catch {
    message.value = 'Не удалось сохранить сценарий в этом браузере.'
    return
  }
  if ((event.submitter as HTMLButtonElement)?.value === 'play') {
    await store.dispatch('game/startScenario', scenario)
    await router.push('/game')
  }
}
</script>

<style scoped>
.editor {
  position: fixed;
  inset: 0;
  display: grid;
  grid-template-columns: minmax(200px, 290px) minmax(0, 1fr);
  background: #18251f;
  color: #eff4ef;
}
aside { padding: 16px; overflow: auto; background: #26372e; }
form, fieldset { display: grid; gap: 6px; margin-block: 12px; }
fieldset { padding: 8px; }
label { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
input, select { min-width: 0; max-width: 60%; }
input[type=number] { width: 5rem; }
h1 { font-size: 1.35rem; }
@media (max-width: 600px) {
  .editor { grid-template-columns: 1fr; grid-template-rows: minmax(0, 48%) minmax(0, 1fr); }
}
</style>
