import type { Scenario } from './scenario'
import { alignBuildingBases } from './placement'

const prefix = 'vue-rts:scenario:1:'

export function savedScenarios(): Scenario[] {
  return Object.keys(localStorage).filter(key => key.startsWith(prefix))
    .map(key => alignBuildingBases(JSON.parse(localStorage.getItem(key)!) as Scenario))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function saveScenario(scenario: Scenario) {
  localStorage.setItem(prefix + scenario.id, JSON.stringify(scenario))
}
