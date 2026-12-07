import { listOptions, runRestOperation } from '@network/rest/index.js';
import { listPoliciesOperation } from './api.js';

export async function listPolicies(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => listPoliciesOperation(listOptions(argv)));
}
