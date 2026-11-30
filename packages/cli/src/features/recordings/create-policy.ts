import { createRecordingPolicy } from './api.js';
import { printMcpResult } from '@output/index.js';
import { withCrossCutting } from '@composition';
import { dryRunGuard, requireKeys } from '@utils/index.js';
import { resolveInput } from '@input/index.js';

type PolicyParams = {
  'display-name': string;
  'client-name': string;
};

function resolveCreatePolicyInput(argv: Record<string, unknown>): PolicyParams {
  const params = resolveInput<PolicyParams>(argv, ['display-name', 'client-name']);
  requireKeys(params, ['display-name', 'client-name']);
  return params;
}

export const createPolicy = withCrossCutting(
  resolveCreatePolicyInput,
  async function createPolicy(argv, token, params) {
    const payload = { displayName: params['display-name'], clientName: params['client-name'] };
    if (dryRunGuard(argv, payload)) return;

    const result = await createRecordingPolicy(token, payload.displayName, payload.clientName);
    printMcpResult(result, argv);
  },
);
