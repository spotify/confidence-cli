import type { Argv } from 'yargs';
import { noop } from '@spotify-confidence/shared-kernel';
import {
  createFactTableCmd,
  FACT_TABLES,
  getFactTableCmd,
  listFactTablesCmd,
} from '@features/data/index.js';
import { safely } from '@utils/index.js';
import { fromFileFlag, idFlag, listFlags, nameFlag } from '@network/rest/index.js';

export const factTablesCommand = {
  command: 'fact-tables',
  describe: 'List, inspect, and create fact tables',
  builder(yargs: Argv) {
    return yargs
      .command(
        'list',
        'List fact tables',
        (y: Argv) => listFlags(y, { query: true }),
        safely(listFactTablesCmd),
      )
      .command(
        'get',
        'Get a fact table, including its lifecycle state',
        (y: Argv) => nameFlag(y, FACT_TABLES),
        safely(getFactTableCmd),
      )
      .command(
        'create',
        'Create one fact table from a resource JSON file',
        (y: Argv) => idFlag(fromFileFlag(y, 'FactTable resource JSON file')),
        safely(createFactTableCmd),
      )
      .demandCommand(1, 'Available actions: list, get, create')
      .strict();
  },
  handler: noop,
};
