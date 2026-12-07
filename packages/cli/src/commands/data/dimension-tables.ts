import type { Argv } from 'yargs';
import { noop } from '@spotify-confidence/shared-kernel';
import {
  createDimensionTableCmd,
  DIMENSION_TABLES,
  getDimensionTableCmd,
  listDimensionTablesCmd,
} from '@features/data/index.js';
import { safely } from '@utils/index.js';
import { fromFileFlag, idFlag, listFlags, nameFlag } from '@network/rest/index.js';

export const dimensionTablesCommand = {
  command: 'dimension-tables',
  describe: 'List, inspect, and create dimension tables',
  builder(yargs: Argv) {
    return yargs
      .command(
        'list',
        'List dimension tables',
        (y: Argv) => listFlags(y, { query: true }),
        safely(listDimensionTablesCmd),
      )
      .command(
        'get',
        'Get a dimension table, including its state and errors',
        (y: Argv) => nameFlag(y, DIMENSION_TABLES),
        safely(getDimensionTableCmd),
      )
      .command(
        'create',
        'Create one dimension table from a resource JSON file',
        (y: Argv) => idFlag(fromFileFlag(y, 'DimensionTable resource JSON file')),
        safely(createDimensionTableCmd),
      )
      .demandCommand(1, 'Available actions: list, get, create')
      .strict();
  },
  handler: noop,
};
