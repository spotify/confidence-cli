import type { Options } from 'yargs';
import { getIntegrations } from '@spotify-confidence/core';

/** Accepts every IDE, superseded ones included, so existing scripts keep working. */
export function ideOption(describe = 'AI coding agent to use'): Options {
  return { type: 'string', choices: getIntegrations().map((i) => i.id), describe };
}

export function dirOption(describe = 'Target project directory'): Options {
  return { type: 'string', describe, normalize: true };
}
