import type { Command } from './types.js';
import { toTuiOptions } from './options.js';
import { startTui } from '@ui/start-tui.js';

export const defaultCommand: Command = {
  name: '$0',
  description: 'Launch the Confidence setup wizard',
  aliases: ['start'],
  handler: (argv) => startTui(toTuiOptions(argv as Record<string, unknown>)),
};
