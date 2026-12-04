import { requireString } from '@spotify-confidence/core';
import { runRestOperation } from '@network/rest/index.js';
import { getPolicyOperation } from './api.js';

export async function getPolicy(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => getPolicyOperation(requireString(argv.policy, 'Policy')));
}
