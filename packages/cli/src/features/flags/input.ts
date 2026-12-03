import { requireString } from '@spotify-confidence/core';
import { checkResourceName, qualify } from '@network/rest/index.js';
import { FLAGS } from './api.js';

/** The flag's resource name (`flags/<key>`) from the `flag-key` argument. */
export function flagName(argv: Record<string, unknown>): string {
  const name = qualify(FLAGS, requireString(argv['flag-key'], 'Flag key'));
  checkResourceName(name, FLAGS);
  return name;
}
