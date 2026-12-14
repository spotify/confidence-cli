import type { Argv } from 'yargs';
import { REGIONS } from '@spotify-confidence/shared-kernel';
import { runBootstrap } from '@features/bootstrap/index.js';
import { safely } from '@utils/index.js';

export const bootstrapCommand = {
  command: 'bootstrap',
  describe: false as const,
  builder(yargs: Argv) {
    return yargs
      .usage(
        '$0 bootstrap --org <name> --email <email> [options]\n\nUnreleased: requires the bootstrap API. Use --dry-run to preview the request.',
      )
      .option('org', {
        type: 'string',
        demandOption: true,
        describe: 'Workspace name (usually your company name)',
      })
      .option('email', {
        type: 'string',
        demandOption: true,
        describe: 'Work email address where the 24h claim link will be sent',
      })
      .option('region', {
        type: 'string',
        choices: REGIONS,
        default: 'EU',
        describe: "Where data is stored; can't be changed later",
      })
      .option('force', {
        type: 'boolean',
        default: false,
        describe: 'Replace existing credentials without asking',
      });
  },
  handler: safely(runBootstrap),
};
