import { extractText } from '@spotify-confidence/core';
import { deleteEventDefinition } from '@network/index.js';
import { confirmOrForce, message } from '@output/index.js';
import { withCrossCutting } from '@composition';
import { dryRunGuard } from '@utils/index.js';

export const deleteEvent = withCrossCutting(async function deleteEvent(argv, token) {
  const name = argv.name as string;

  if (dryRunGuard(argv, { action: 'delete', name })) return;
  if (!(await confirmOrForce(argv, `Delete event definition "${name}"? This cannot be undone.`))) {
    return;
  }

  extractText(await deleteEventDefinition(token, name));
  message(`Event definition "${name}" deleted.`);
});
