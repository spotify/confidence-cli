import { REPORT_FILENAME } from '../report-templates.js';
import { loadStep } from '../steps/load.js';

export function summary(step: number): string {
  return loadStep('summary.md', { STEP: step, REPORT_FILENAME });
}

export function rules(): string {
  return loadStep('rules.md');
}
