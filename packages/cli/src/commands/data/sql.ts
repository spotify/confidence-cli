import type { Argv } from 'yargs';
import { noop } from '@spotify-confidence/shared-kernel';
import {
  DEFAULT_WAIT_SECONDS,
  MAX_WAIT_SECONDS,
  previewSqlCmd,
  SQL_JOBS,
  sqlSchemaCmd,
  sqlStatusCmd,
} from '@features/data/index.js';
import { safely } from '@utils/index.js';
import { fromFileFlag, nameFlag } from '@network/rest/index.js';

export const sqlCommand = {
  command: 'sql',
  describe: 'Preview SQL and inspect warehouse query jobs',
  builder(yargs: Argv) {
    return yargs
      .command(
        'preview',
        'Run a bounded warehouse preview query (may incur warehouse costs)',
        (y: Argv) =>
          fromFileFlag(y, 'JSON file containing only {"query": "..."}')
            .option('wait', {
              type: 'boolean',
              default: false,
              describe: 'Wait for the job to finish',
            })
            .option('timeout', {
              type: 'number',
              default: DEFAULT_WAIT_SECONDS,
              describe: `Maximum wait in seconds (at most ${MAX_WAIT_SECONDS})`,
            }),
        safely(previewSqlCmd),
      )
      .command(
        'status',
        'Inspect a SQL job without starting or retrying it',
        (y: Argv) => nameFlag(y, SQL_JOBS),
        safely(sqlStatusCmd),
      )
      .command(
        'schema',
        'Show a SQL job’s schema and issues (sample rows are never printed)',
        (y: Argv) => nameFlag(y, SQL_JOBS),
        safely(sqlSchemaCmd),
      )
      .demandCommand(1, 'Available actions: preview, status, schema')
      .strict();
  },
  handler: noop,
};
