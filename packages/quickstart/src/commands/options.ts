import type { Options } from 'yargs';
import { ONBOARDING_FEATURES, goalsFromFeatures } from '@spotify-confidence/shared-kernel';
import type { TuiOptions } from '@ui/start-tui.js';

export type CliOption = {
  name: string;
  /** How the flag is written in the help text. */
  usage: string;
  /** Help description, when it reads differently from the yargs one. */
  help?: string;
  option: Options;
};

/** Wizard launch options, also registered by `confidence quickstart`. */
export const LAUNCH_OPTIONS = {
  profile: { type: 'string', describe: 'Use named auth profile' },
  dir: {
    type: 'string',
    describe: 'Project directory to run the wizard in',
    normalize: true,
  },
  features: {
    type: 'string',
    array: true,
    choices: ONBOARDING_FEATURES,
    describe: 'Pre-select onboarding features (skips feature selection screen)',
  },
} as const satisfies Record<string, Options>;

/** Maps parsed yargs arguments (global `dry-run`/`debug`/`telemetry` included) to wizard options. */
export function toTuiOptions(
  argv: Record<string, unknown>,
  defaults?: { features?: string[] },
): TuiOptions {
  const features = (argv.features as string[] | undefined) ?? defaults?.features;
  return {
    profile: argv.profile as string | undefined,
    dryRun: Boolean(argv.dryRun),
    debug: Boolean(argv.debug),
    dir: argv.dir as string | undefined,
    goals: features && goalsFromFeatures(features),
    telemetry: argv.telemetry !== false,
  };
}

/** Options shared by the yargs parser and the help text, in help order. */
export const CLI_OPTIONS: CliOption[] = [
  { name: 'profile', usage: '--profile <name>', option: LAUNCH_OPTIONS.profile },
  { name: 'dir', usage: '--dir <path>', option: LAUNCH_OPTIONS.dir },
  { name: 'features', usage: '--features <f>', option: LAUNCH_OPTIONS.features },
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
