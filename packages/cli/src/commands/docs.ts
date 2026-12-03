import { noop } from '@spotify-confidence/shared-kernel';
import type { Argv } from 'yargs';
import { searchDocs, grepDocs, readDocs } from '@features/docs/index.js';
import { safely } from '@utils/index.js';

export const docsCommand = {
  command: 'docs <action>',
  describe: 'Search and read Confidence documentation',
  builder(yargs: Argv) {
    return yargs
      .command(
        'search <query>',
        'Find docs pages containing all the words in a query',
        (y: Argv) =>
          y
            .positional('query', { type: 'string', demandOption: true })
            .option('limit', { type: 'number', default: 10, describe: 'Maximum results' }),
        safely(searchDocs),
      )
      .command(
        'grep <pattern>',
        'Find docs lines matching a regular expression (case-insensitive)',
        (y: Argv) =>
          y
            .positional('pattern', { type: 'string', demandOption: true })
            .option('limit', { type: 'number', default: 100, describe: 'Maximum matching lines' }),
        safely(grepDocs),
      )
      .command(
        'read <page>',
        'Read a docs page in the terminal',
        (y: Argv) => y.positional('page', { type: 'string', demandOption: true }),
        safely(readDocs),
      )
      .demandCommand(1)
      .strict();
  },
  handler: noop,
};
