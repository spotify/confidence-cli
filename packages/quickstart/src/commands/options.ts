import type { Options } from 'yargs';
import { ONBOARDING_FEATURES } from '@spotify-confidence/shared-kernel';

export type CliOption = {
  name: string;
  /** How the flag is written in the help text. */
  usage: string;
  /** Help description, when it reads differently from the yargs one. */
  help?: string;
  option: Options;
};

/** Options shared by the yargs parser and the help text, in help order. */
export const CLI_OPTIONS: CliOption[] = [
  {
    name: 'dir',
    usage: '--dir <path>',
    option: {
      type: 'string',
      describe: 'Project directory to run the wizard in',
      normalize: true,
    },
  },
  {
    name: 'features',
    usage: '--features <f>',
    option: {
      type: 'string',
      array: true,
      choices: ONBOARDING_FEATURES,
      describe: 'Pre-select onboarding features (skips feature selection screen)',
    },
  },
  {
    name: 'dry-run',
    usage: '--dry-run',
    option: {
      type: 'boolean',
      default: false,
      describe: 'Run without making real API calls',
    },
  },
  {
    name: 'debug',
    usage: '--debug',
    option: {
      type: 'boolean',
      default: false,
      describe: 'Enable debug output and preserve terminal history',
    },
  },
  {
    name: 'color',
    usage: '--no-color',
    help: 'Disable colors',
    option: {
      type: 'boolean',
      default: true,
      describe: 'Enable colors (use --no-color to disable)',
    },
  },
  {
    name: 'telemetry',
    usage: '--no-telemetry',
    help: 'Disable anonymous usage telemetry',
    option: {
      type: 'boolean',
      default: true,
      describe: 'Collect anonymous usage telemetry (disable with --no-telemetry)',
    },
  },
];
