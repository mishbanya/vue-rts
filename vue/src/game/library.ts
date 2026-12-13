import type { Scenario } from './scenario'

const prefix = 'vue-rts:scenario:1:'

export function savedScenarios(): Scenario[] {
  return Object.keys(localStorage).filter(key => key.startsWith(prefix))
    .map(key => JSON.parse(localStorage.getItem(key)!) as Scenario)
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function saveScenario(scenario: Scenario) {
  localStorage.setItem(prefix + scenario.id, JSON.stringify(scenario))
}
