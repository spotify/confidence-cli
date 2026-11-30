import { createCryptoKey } from './api.js';
import { printMcpResult } from '@output/index.js';
import { withCrossCutting } from '@composition';
import { dryRunGuard, requireKeys } from '@utils/index.js';
import { resolveInput } from '@input/index.js';

type CryptoKeyParams = {
  'crypto-key-id': string;
};

function resolveCreateCryptoKeyCmdInput(argv: Record<string, unknown>): CryptoKeyParams {
  const params = resolveInput<CryptoKeyParams>(argv, ['crypto-key-id']);
  requireKeys(params, ['crypto-key-id']);
  return params;
}

export const createCryptoKeyCmd = withCrossCutting(
  resolveCreateCryptoKeyCmdInput,
  async function createCryptoKeyCmd(argv, token, params) {
    if (dryRunGuard(argv, { cryptoKeyId: params['crypto-key-id'] })) return;

    const result = await createCryptoKey(token, params['crypto-key-id']);
    printMcpResult(result, argv);
  },
);
