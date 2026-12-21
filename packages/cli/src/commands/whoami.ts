import { fetchUserInfo, readClaims } from '@spotify-confidence/core';
import { print, extractFlags } from '@output/index.js';
import { requireAuth, safely } from '@utils/index.js';

export const whoamiCommand = {
  command: 'whoami',
  describe: 'Show current user, org, region, and token expiry',
  handler: safely(async function whoami(argv) {
    const profile = argv.profile as string | undefined;
    const token = await requireAuth(profile);
    if (!token) return;

    const { organization, region, workspace, exp } = readClaims(token);
    const { email } = await fetchUserInfo(token);

    print({
      data: {
        email: email ?? 'unknown',
        organization: organization ?? 'unknown',
        region,
        workspace: workspace ?? 'unknown',
        expires: exp ? new Date(exp * 1000).toISOString() : 'unknown',
        profile: profile ?? 'default',
      },
      flags: extractFlags(argv),
    });
  }),
};
