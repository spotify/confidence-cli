import { clearTokens } from '@spotify-confidence/core';
import { extractFlags, isJsonOutput, message, print } from '@output/index.js';
import { dryRunGuard, safely } from '@utils/index.js';

export const logoutCommand = {
  command: 'logout',
  describe: 'Clear stored credentials',
  handler: safely(async (argv) => {
    if (dryRunGuard(argv, { command: 'logout' })) return;
    const profile = argv.profile as string | undefined;
    clearTokens(profile);
    const flags = extractFlags(argv);
    if (isJsonOutput(flags)) {
      print({ data: { message: 'Logged out.' }, flags });
    } else {
      message('Logged out.');
    }
  }),
};
