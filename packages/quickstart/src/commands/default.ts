import { goalsFromFeatures } from '@spotify-confidence/shared-kernel';
import type { Command } from './types.js';
import { startTui } from '@ui/start-tui.js';

export const defaultCommand: Command = {
  name: '$0',
  description: 'Launch the Confidence setup wizard',
  aliases: ['start'],
  handler: async (argv) => {
    const args = argv as Record<string, unknown>;
    const dryRun = Boolean(args['dry-run'] ?? args.dryRun);
    const debug = Boolean(args.debug);
    const dir = args.dir as string | undefined;
    const features = args.features as string[] | undefined;
    const goals = features && goalsFromFeatures(features);

    const telemetry = args.telemetry !== false;

    await startTui({ dryRun, debug, dir, goals, telemetry });
  },
};
