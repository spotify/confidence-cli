import { interpolate } from '@spotify-confidence/core';

/**
 * Fills in a step's markdown. Import the step `with { type: 'text' }`, so the compiled binary
 * embeds it.
 */
export function loadStep(markdown: string, vars: Record<string, string | number> = {}): string {
  const raw = markdown.trimEnd();
  return Object.keys(vars).length > 0 ? interpolate(raw, vars) : raw;
}
