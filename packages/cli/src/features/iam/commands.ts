import { requireString } from '@spotify-confidence/core';
import { listOptions, resourceName, runRestOperation } from '@network/rest/index.js';
import { getClientOperation, listClientsOperation, listCredentialsOperation } from './api.js';
import { CLIENTS } from './clients.js';

export async function listClientsCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => listClientsOperation(listOptions(argv)));
}

export async function getClientCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => getClientOperation(resourceName(argv, CLIENTS)));
}

export async function listCredentialsCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () =>
    listCredentialsOperation(requireString(argv.client, '--client'), {
      ...listOptions(argv),
      showSecrets: argv['show-secrets'] === true,
    }),
  );
}
