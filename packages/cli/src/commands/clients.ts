import type { Argv } from 'yargs';
import { noop } from '@spotify-confidence/shared-kernel';
import { CLIENTS, getClientCmd, listClientsCmd, listCredentialsCmd } from '@features/iam/index.js';
import { listFlags, nameFlag } from '@network/rest/index.js';
import { safely } from '@utils/index.js';

export const clientsCommand = {
  command: 'clients <action>',
  describe: 'List flag resolve clients and their credentials',
  builder(yargs: Argv) {
    return yargs
      .command('list', 'List clients', (y: Argv) => listFlags(y), safely(listClientsCmd))
      .command('get', 'Get a client', (y: Argv) => nameFlag(y, CLIENTS), safely(getClientCmd))
      .command('credentials <action>', 'Manage client credentials', (y: Argv) =>
        y
          .command(
            'list',
            "List a client's credentials",
            (yy: Argv) =>
              listFlags(yy)
                .option('client', {
                  type: 'string',
                  demandOption: true,
                  describe: 'Client name (clients/<id>) or display name',
                })
                .option('show-secrets', {
                  type: 'boolean',
                  default: false,
                  describe: 'Print client secrets in full instead of masked',
                }),
            safely(listCredentialsCmd),
          )
          .demandCommand(1, 'Available actions: list')
          .strict(),
      )
      .demandCommand(
        1,
        'Available actions: list, get, credentials. Run "confidence clients --help" for details.',
      )
      .strict();
  },
  handler: noop,
};
