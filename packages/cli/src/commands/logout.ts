import { clearTokens } from '@spotify-confidence/core';
import { message } from '@output/index.js';
import { safely } from '@utils/index.js';

export const logoutCommand = {
  command: 'logout',
  describe: 'Clear stored credentials',
  handler: safely(async (argv) => {
    clearTokens(argv.profile as string | undefined);
    message('Logged out.');
  }),
};
