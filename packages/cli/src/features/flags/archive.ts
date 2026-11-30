import { archiveFlag } from '@network/index.js';
import { confirmOrForce, fail, message } from '@output/index.js';
import { withCrossCutting } from '@composition';
import { dryRunGuard } from '@utils/index.js';

export const archiveFlagCmd = withCrossCutting(async function archiveFlagCmd(argv, token) {
  const flagKey = argv['flag-key'] as string;

  if (dryRunGuard(argv, { action: 'archive', flagKey })) return;
  if (!(await confirmOrForce(argv, `Archive flag "${flagKey}"? This cannot be undone.`))) return;

  const result = await archiveFlag(token, flagKey);

  if (!result.ok) {
    fail(result.error.message);
    return;
  }

  message(`Flag "${flagKey}" archived.`);
});
