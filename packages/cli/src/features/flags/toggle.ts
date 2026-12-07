import { requireString } from '@spotify-confidence/core';
import { runRestOperation } from '@network/rest/index.js';
import { toggleFlagOperation } from './api.js';
import { flagName } from './input.js';

export async function toggleFlagCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () =>
    toggleFlagOperation({
      name: flagName(argv),
      client: requireString(argv.client, '--client'),
      enabled: argv.on === true,
    }),
  );
}
