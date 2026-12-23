import { CONFIDENCE_DOCS_URL } from '@spotify-confidence/core';

import preflightStep from '../steps/preflight.md' with { type: 'text' };
import { loadStep } from '../steps/load.js';

export function preflight(toolVars: Record<string, string>): string {
  return loadStep(preflightStep, { DOCS_URL: CONFIDENCE_DOCS_URL, ...toolVars });
}
