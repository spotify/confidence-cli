import type { Command } from './types.js';
import { toTuiOptions } from './options.js';
import { startTui } from '@ui/start-tui.js';

export const defaultCommand: Command = {
  name: '$0',
  description: 'Launch the Confidence setup wizard',
  aliases: ['start'],
  async handler(argv) {
    try {
      await startTui(toTuiOptions(argv as Record<string, unknown>));
    } catch (err) {
      // Yargs would print the help text and a stack trace.
      console.error((err as Error).message);
      process.exitCode = 1;
    }
  },
};
