import type { Options } from 'yargs';
import { getIdeIds } from '@spotify-confidence/core';

export function ideOption(describe = 'AI coding agent to use'): Options {
  return { type: 'string', choices: getIdeIds(), describe };
}

export function dirOption(describe = 'Target project directory'): Options {
  return { type: 'string', describe, normalize: true };
}
