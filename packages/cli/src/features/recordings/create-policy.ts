import { runRestOperation } from '@network/rest/index.js';
import { resolveInput } from '@input/index.js';
import { requireKeys } from '@utils/index.js';
import { createPolicyOperation } from './api.js';

type PolicyParams = {
  'display-name': string;
  'client-name': string;
};

export async function createPolicy(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const params = resolveInput<PolicyParams>(argv, ['display-name', 'client-name']);
    requireKeys(params, ['display-name', 'client-name']);
    return createPolicyOperation({
      displayName: params['display-name'],
      client: params['client-name'],
    });
  });
}
