import { requireString } from '@spotify-confidence/core';
import { runRestOperation } from '@network/rest/index.js';
import { resolveInput } from '@input/index.js';
import { updatePolicyOperation } from './api.js';

type UpdateParams = {
  'display-name'?: string;
  'client-name'?: string;
};

export async function updatePolicy(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const params = resolveInput<UpdateParams>(argv, ['display-name', 'client-name']);
    return updatePolicyOperation({
      policy: requireString(argv.policy, 'Policy'),
      displayName: params['display-name'],
      client: params['client-name'],
    });
  });
}
