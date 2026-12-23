import scaffoldStep from '../steps/scaffold.md' with { type: 'text' };
import { loadStep } from '../steps/load.js';

export function scaffold(framework: string, step: number): string {
  return loadStep(scaffoldStep, { STEP: step, FRAMEWORK: framework });
}
