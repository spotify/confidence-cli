import { ONBOARDING_FEATURES, goalsFromFeatures } from '@spotify-confidence/shared-kernel';

import { isDryRun } from '@utils/index.js';

export const QUICKSTART_BUILDER = {
  dir: {
    type: 'string' as const,
    describe: 'Project directory to run the wizard in',
    normalize: true,
  },
  features: {
    type: 'string' as const,
    array: true,
    choices: ONBOARDING_FEATURES,
    describe: 'Pre-select onboarding features',
  },
} as const;

export async function launchQuickstart(
  argv: Record<string, unknown>,
  defaults?: { features?: string[] },
) {
  const dryRun = isDryRun(argv);
  const debug = Boolean(argv.debug);
  const dir = argv.dir as string | undefined;
  const features = (argv.features as string[] | undefined) ?? defaults?.features;
  const goals = features && goalsFromFeatures(features);

  const telemetry = argv.telemetry !== false;

  const { startTui } = await import('@spotify-confidence/quickstart');
  await startTui({ dryRun, debug, dir, goals, telemetry });
}
