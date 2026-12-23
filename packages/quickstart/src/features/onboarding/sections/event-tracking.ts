import { referenceInstruction } from '@spotify-confidence/core';

import instrumentEventsStep from '../steps/instrument-events.md' with { type: 'text' };
import { loadStep } from '../steps/load.js';

export function instrumentEvents(framework: string, step: number, isEmptyProject: boolean): string {
  return loadStep(instrumentEventsStep, {
    STEP: step,
    FRAMEWORK: framework,
    SKILL_READ_INSTRUCTION: referenceInstruction('instrument-events'),
    DOMAIN_CONTEXT: isEmptyProject
      ? "The project was just scaffolded — treat the sample app's features as the domain."
      : "Study the project's codebase to understand its domain, UI flows, and business logic.",
  });
}
