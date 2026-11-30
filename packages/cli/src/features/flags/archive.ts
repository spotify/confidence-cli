import { archiveFlag } from './api.js';
import { confirmOrForce, message } from '@output/index.js';
import { withCrossCutting } from '@composition';
import { unwrapApiResult } from '@network/index.js';
import { dryRunGuard } from '@utils/index.js';

export const archiveFlagCmd = withCrossCutting(async function archiveFlagCmd(argv, token) {
  const flagKey = argv['flag-key'] as string;

  if (dryRunGuard(argv, { action: 'archive', flagKey })) return;
  if (!(await confirmOrForce(argv, `Archive flag "${flagKey}"? This cannot be undone.`))) return;

  unwrapApiResult(await archiveFlag(token, flagKey));

  message(`Flag "${flagKey}" archived.`);
});
