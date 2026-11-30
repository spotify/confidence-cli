import { dryRunEffects } from './dry-run.js';
import { realEffects } from './real.js';
import type { WizardEffects } from './types.js';

export { realEffects } from './real.js';
export type {
  McpDetection,
  McpPreference,
  OnboardingRunCallbacks,
  OnboardingRunInput,
  WizardEffects,
} from './types.js';

export function createEffects(dryRun: boolean): WizardEffects {
  return dryRun ? dryRunEffects : realEffects;
}
