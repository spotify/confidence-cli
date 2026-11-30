import { listFlags } from '@network/index.js';
import { extractFlags, fail, print } from '@output/index.js';
import { withCrossCutting } from '@composition';
import { flagKey, flagStatus } from './format.js';

export const listFlagsCmd = withCrossCutting(async function listFlagsCmd(argv, token) {
  const result = await listFlags(token, {
    pageToken: argv['page-token'] as string | undefined,
  });

  if (!result.ok) {
    fail(result.error.message);
    return;
  }

  const flags = result.data.flags ?? [];

  print({
    data: flags.map((f) => ({
      key: flagKey(f),
      status: flagStatus(f),
      variants: String(f.variants?.length ?? 0),
      updated: f.updateTime ?? '',
    })),
    columns: [
      { key: 'key', header: 'Flag Key' },
      { key: 'status', header: 'Status' },
      { key: 'variants', header: 'Variants' },
      { key: 'updated', header: 'Updated' },
    ],
    json: flags,
    nextPageToken: result.data.nextPageToken,
    flags: extractFlags(argv),
    empty: 'No flags found.',
  });
});
