import type { Argv } from 'yargs';
import { noop } from '@spotify-confidence/shared-kernel';
import { ENTITIES, getEntityCmd, listEntitiesCmd } from '@features/data/index.js';
import { safely } from '@utils/index.js';
import { listFlags, nameFlag } from '@network/rest/index.js';

export const entitiesCommand = {
  command: 'entities',
  describe: 'Read Confidence entities',
  builder(yargs: Argv) {
    return yargs
      .command('list', 'List entities', (y: Argv) => listFlags(y), safely(listEntitiesCmd))
      .command('get', 'Get an entity', (y: Argv) => nameFlag(y, ENTITIES), safely(getEntityCmd))
      .demandCommand(1, 'Available actions: list, get')
      .strict();
  },
  handler: noop,
};
