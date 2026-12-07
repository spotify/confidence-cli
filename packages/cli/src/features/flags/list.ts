import { extractFlags, print } from '@output/index.js';
import { listOperation, listOptions, runRestOperation } from '@network/rest/index.js';
import { FLAGS, type FlagResource } from './api.js';
import { flagKey, flagStatus } from './format.js';

export async function listFlagsCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => ({
    ...listOperation(FLAGS, listOptions(argv)),
    render: (data) => {
      const { flags = [], nextPageToken } = data as {
        flags?: FlagResource[];
        nextPageToken?: string;
      };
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
        nextPageToken,
        flags: extractFlags(argv),
        empty: 'No flags found.',
      });
    },
  }));
}
