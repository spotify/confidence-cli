import { interpolate } from '@spotify-confidence/core';

// Imported as text so every build (Bun, at run time and in the compiled binary) embeds the steps.
import generateReport from './generate-report.md' with { type: 'text' };
import instrumentEvents from './instrument-events.md' with { type: 'text' };
import integrateFeatureFlags from './integrate-feature-flags.md' with { type: 'text' };
import integrateRecording from './integrate-recording.md' with { type: 'text' };
import preflight from './preflight.md' with { type: 'text' };
import rules from './rules.md' with { type: 'text' };
import scaffold from './scaffold.md' with { type: 'text' };
import summary from './summary.md' with { type: 'text' };

const STEPS = {
  'generate-report.md': generateReport,
  'instrument-events.md': instrumentEvents,
  'integrate-feature-flags.md': integrateFeatureFlags,
  'integrate-recording.md': integrateRecording,
  'preflight.md': preflight,
  'rules.md': rules,
  'scaffold.md': scaffold,
  'summary.md': summary,
} as const;

export type StepFile = keyof typeof STEPS;

export function loadStep(filename: StepFile, vars: Record<string, string | number> = {}): string {
  const raw = STEPS[filename].trimEnd();
  return Object.keys(vars).length > 0 ? interpolate(raw, vars) : raw;
}
