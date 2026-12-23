import type { Argv } from 'yargs';
import { noop } from '@spotify-confidence/shared-kernel';
import { CLIENTS, getClientCmd, listClientsCmd, listCredentialsCmd } from '#features/iam/index.js';
import { prewarmCmd } from '#features/prewarm/index.js';
import { listFlags, nameFlag } from '#network/rest/index.js';
import { safely } from '#utils/index.js';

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
          .command(
            'prewarm <credential>',
            "Register a credential's module profiles ahead of its first SDK start",
            (yy: Argv) =>
              yy
                .positional('credential', {
                  type: 'string',
                  describe: 'Credential name (clients/<id>/clientCredentials/<id>)',
                })
                .option('module-profile', {
                  type: 'string',
                  array: true,
                  describe:
                    'Resolver module profile to warm, e.g. OPENFEATURE_MT_1 (repeatable). Not the auth --profile',
                })
                .option('sdk', {
                  type: 'string',
                  array: true,
                  describe:
                    'SDK whose profile to warm: java, go, js, python, cloudflare (repeatable)',
                })
                .option('wait', {
                  type: 'boolean',
                  default: false,
                  describe: 'Wait until the modules are published on the CDN',
                })
                .epilog(
                  'Without --module-profile or --sdk, profiles are suggested from the last 7 days ' +
                    'of resolve telemetry. When the CLI cannot choose and cannot prompt (no TTY or ' +
                    'JSON output), it prints the candidates and exits with code 2.',
                ),
            safely(prewarmCmd),
          )
          .demandCommand(1, 'Available actions: list, prewarm')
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
