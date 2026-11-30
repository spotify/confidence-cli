import { createCryptoKey } from '@network/index.js';
import { printMcpResult } from '@output/index.js';
import { withCrossCutting } from '@composition';
import { dryRunGuard, requireKeys } from '@utils/index.js';
import { resolveInput } from '@input/index.js';

type CryptoKeyParams = {
  'crypto-key-id': string;
};

export const createCryptoKeyCmd = withCrossCutting(async function createCryptoKeyCmd(argv, token) {
  const params = resolveInput<CryptoKeyParams>(argv, ['crypto-key-id']);
  requireKeys(params, ['crypto-key-id']);

  if (dryRunGuard(argv, { cryptoKeyId: params['crypto-key-id'] })) return;

  const result = await createCryptoKey(token, params['crypto-key-id']);
  printMcpResult(result, argv);
});
