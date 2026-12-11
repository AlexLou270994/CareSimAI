import { scenario1Mobilisation } from './scenario1-mobilisation.js';
import { scenario2PostopPain } from './scenario2-postop-pain.js';
import { scenario3CopdDyspnea } from './scenario3-copd-dyspnea.js';
import { scenario4DementiaAgitation } from './scenario4-dementia-agitation.js';
import type { ScenarioDefinition } from '../types.js';

export {
  scenario1Mobilisation,
  scenario2PostopPain,
  scenario3CopdDyspnea,
  scenario4DementiaAgitation,
};

export const SCENARIOS: ScenarioDefinition[] = [
  scenario1Mobilisation,
  scenario2PostopPain,
  scenario3CopdDyspnea,
  scenario4DementiaAgitation,
];

export const SCENARIO_MAP: Record<string, ScenarioDefinition> = Object.fromEntries(
  SCENARIOS.map((scenario) => [scenario.id, scenario])
);

export function getScenarioById(id: string): ScenarioDefinition | undefined {
  return SCENARIO_MAP[id];
}
