import { listFlags } from './api.js';
import { extractFlags, print } from '@output/index.js';
import { withCrossCutting } from '@composition';
import { unwrapApiResult } from '@network/index.js';
import { flagKey, flagStatus } from './format.js';

export const listFlagsCmd = withCrossCutting(async function listFlagsCmd(argv, token) {
  const result = unwrapApiResult(
    await listFlags(token, { pageToken: argv['page-token'] as string | undefined }),
  );

  const flags = result.flags ?? [];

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
    nextPageToken: result.nextPageToken,
    flags: extractFlags(argv),
    empty: 'No flags found.',
  });
});
