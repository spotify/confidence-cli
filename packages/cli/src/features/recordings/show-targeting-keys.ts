import { requireString } from '@spotify-confidence/core';
import { runRestOperation } from '@network/rest/index.js';
import { showTargetingKeysOperation } from './api.js';

export async function showTargetingKeys(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () =>
    showTargetingKeysOperation(requireString(argv.client, 'Client')),
  );
}
