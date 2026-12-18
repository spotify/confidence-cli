import { clearTokens } from '@spotify-confidence/core';
import { extractFlags, isJsonOutput, message, print } from '@output/index.js';
import { dryRunGuard, safely } from '@utils/index.js';

export const logoutCommand = {
  command: 'logout',
  describe: 'Clear saved credentials and cancel pending sign-in for the selected profile',
  handler: safely(async (argv) => {
    const profile = argv.profile as string | undefined;
    if (dryRunGuard(argv, { command: 'logout', profile: profile ?? null })) return;
    clearTokens(profile);
    const flags = extractFlags(argv);
    if (isJsonOutput(flags)) {
      print({ data: { message: 'Logged out.' }, flags });
    } else {
      message('Logged out.');
    }
  }),
};
