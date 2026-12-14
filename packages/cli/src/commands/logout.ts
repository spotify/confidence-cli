import { clearTokens, readCredentials, revokeDeviceToken } from '@spotify-confidence/core';
import { message } from '@output/index.js';
import { safely } from '@utils/index.js';

export const logoutCommand = {
  command: 'logout',
  describe: 'Clear stored credentials',
  handler: safely(async (argv) => {
    const profile = argv.profile as string | undefined;
    const creds = readCredentials(profile);
    try {
      if (creds?.authSource === 'device' && creds.refreshToken) {
        await revokeDeviceToken(creds.refreshToken);
      }
    } finally {
      clearTokens(profile);
    }
    message('Logged out.');
  }),
};
