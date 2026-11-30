import { isDefined } from '@spotify-confidence/shared-kernel';
import { queryEventsUsage } from './api.js';
import { printMcpResult } from '@output/index.js';
import { withCrossCutting } from '@composition';
import { validateRange } from '@utils/index.js';

export const eventUsage = withCrossCutting(async function eventUsage(argv, token) {
  const name = argv.name as string;
  const daysBack = argv.days as number | undefined;

  if (isDefined(daysBack)) validateRange(daysBack, '--days', 1, 7);

  const result = await queryEventsUsage(token, name, { daysBack });
  printMcpResult(result, argv);
});
