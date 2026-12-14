import { noop } from '@spotify-confidence/shared-kernel';
import type { Argv } from 'yargs';
import { QUICKSTART_BUILDER, launchQuickstart } from '@features/quickstart/index.js';
import {
  listFlagsCmd,
  getFlagCmd,
  createFlagCmd,
  updateFlagCmd,
  toggleFlagCmd,
  targetFlagCmd,
  archiveFlagCmd,
  evalFlagCmd,
} from '@features/flags/index.js';
import { listFlags } from '@network/rest/index.js';
import { safely } from '@utils/index.js';

export const flagsCommand = {
  command: 'flags <action>',
  describe: 'Manage feature flags',
  builder(yargs: Argv) {
    return yargs
      .command(
        'setup',
        'Launch interactive TUI wizard to set up feature flags (human terminals)',
        QUICKSTART_BUILDER,
        async (argv) => {
          await launchQuickstart(argv as Record<string, unknown>, { features: ['flags'] });
        },
      )
      .command('list', 'List all flags in project', (y: Argv) => listFlags(y), safely(listFlagsCmd))
      .command(
        'get <flag-key>',
        'Get flag details (variants, targeting, status)',
        (y: Argv) => y.positional('flag-key', { type: 'string', demandOption: true }),
        safely(getFlagCmd),
      )
      .command(
        'create <flag-key>',
        'Create a new flag',
        (y: Argv) =>
          y
            .positional('flag-key', { type: 'string', demandOption: true })
            .option('description', {
              alias: 'd',
              type: 'string',
              describe: 'Flag description',
            })
            .option('variant', {
              type: 'string',
              array: true,
              describe:
                'Variant and its value as JSON matching the schema (e.g. --variant on=\'{"enabled":true}\' --variant off=\'{"enabled":false}\')',
            })
            .option('schema', {
              type: 'string',
              describe:
                'Flag schema as JSON, as the API takes it (default: {"schema":{"enabled":{"boolSchema":{}}}})',
            })
            .option('client', { type: 'string', describe: 'Client name for the flag' })
            .option('from-file', { type: 'string', describe: 'Read options from JSON file' }),
        safely(createFlagCmd),
      )
      .command(
        'update <flag-key>',
        'Update flag description or variants',
        (y: Argv) =>
          y
            .positional('flag-key', { type: 'string', demandOption: true })
            .option('description', {
              alias: 'd',
              type: 'string',
              describe: 'New description',
            })
            .option('add-variant', {
              type: 'string',
              array: true,
              describe:
                'Variant to add, with its value as JSON (e.g. --add-variant beta=\'{"enabled":true}\')',
            })
            .option('from-file', { type: 'string', describe: 'Read options from JSON file' }),
        safely(updateFlagCmd),
      )
      .command(
        'toggle <flag-key>',
        'Enable or disable a flag for a client',
        (y: Argv) =>
          y
            .positional('flag-key', { type: 'string', demandOption: true })
            .option('on', { type: 'boolean', describe: 'Enable the flag' })
            .option('off', { type: 'boolean', describe: 'Disable the flag' })
            .option('client', {
              type: 'string',
              describe: 'Client name for the flag',
              demandOption: true,
            })
            .conflicts('on', 'off')
            .check((args) => {
              if (!args.on && !args.off) {
                throw new Error('Provide either --on or --off.');
              }
              return true;
            }),
        safely(toggleFlagCmd),
      )
      .command(
        'target <flag-key>',
        'View or update targeting rules',
        (y: Argv) =>
          y
            .positional('flag-key', { type: 'string', demandOption: true })
            .option('add', {
              type: 'string',
              describe: 'Add rule as variant:percentage pairs (e.g. on:80,off:20)',
            })
            .option('targeting-key', {
              type: 'string',
              describe: 'Targeting key for the rule (used with --add)',
            })
            .option('from-file', {
              type: 'string',
              describe: 'Read rule from JSON file',
            }),
        safely(targetFlagCmd),
      )
      .command(
        'eval [flag-key]',
        'Evaluate one or all flags using the public resolve API',
        (y: Argv) =>
          y
            .positional('flag-key', {
              type: 'string',
              describe: 'Optional flag key (omit to evaluate all flags for the client)',
            })
            .option('client-secret', {
              type: 'string',
              describe:
                'Client credential secret (see "confidence clients credentials list --client <name> --show-secrets")',
            })
            .option('client', {
              type: 'string',
              describe:
                'Client name (clients/<id>) or display name; fetches the client secret automatically',
            })
            .conflicts('client', 'client-secret')
            .check((args) => {
              if (!args.clientSecret && !args.client) {
                throw new Error('Provide either --client-secret or --client.');
              }
              return true;
            })
            .option('context', {
              type: 'string',
              describe: 'Evaluation context as a JSON object (e.g. \'{"user_id":"u1"}\')',
            })
            .option('apply', {
              type: 'boolean',
              default: false,
              describe: 'Record flag apply events on evaluation',
            }),
        safely(evalFlagCmd),
      )
      .command(
        'archive <flag-key>',
        'Archive a flag',
        (y: Argv) =>
          y.positional('flag-key', { type: 'string', demandOption: true }).option('force', {
            alias: 'f',
            type: 'boolean',
            describe: 'Skip confirmation prompt',
          }),
        safely(archiveFlagCmd),
      )
      .demandCommand(1, 'Run "confidence flags --help" to see available actions.')
      .strict();
  },
  handler: noop,
};
