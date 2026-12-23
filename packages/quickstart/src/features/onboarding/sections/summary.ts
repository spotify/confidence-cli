import { REPORT_FILENAME } from '../report-templates.js';
import summaryStep from '../steps/summary.md' with { type: 'text' };
import rulesStep from '../steps/rules.md' with { type: 'text' };
import { loadStep } from '../steps/load.js';

export function summary(step: number): string {
  return loadStep(summaryStep, { STEP: step, REPORT_FILENAME });
}

export function rules(): string {
  return loadStep(rulesStep);
}
