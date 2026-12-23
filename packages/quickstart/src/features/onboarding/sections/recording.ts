import { referenceInstruction } from '@spotify-confidence/core';

import integrateRecordingStep from '../steps/integrate-recording.md' with { type: 'text' };
import { loadStep } from '../steps/load.js';

export function integrateRecording(
  framework: string,
  step: number,
  isEmptyProject: boolean,
): string {
  return loadStep(integrateRecordingStep, {
    STEP: step,
    FRAMEWORK: framework,
    SKILL_READ_INSTRUCTION: referenceInstruction('setup-session-recording'),
    DOMAIN_CONTEXT: isEmptyProject
      ? "The project was just scaffolded — configure recording on the sample app's main view."
      : "Identify the app's entry point or root layout where the session recorder should be initialized.",
  });
}
