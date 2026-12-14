import {
  decodeJwtPayload,
  envClientCredentials,
  extractRegion,
  fetchUserEmail,
  extractOrganization,
  extractWorkspace,
  readCredentials,
} from '@spotify-confidence/core';
import { print, extractFlags } from '@output/index.js';
import { requireAuth, safely } from '@utils/index.js';

export const whoamiCommand = {
  command: 'whoami',
  describe: 'Show current user, org, region, and token expiry',
  handler: safely(async function whoami(argv) {
    const profile = argv.profile as string | undefined;
    const token = await requireAuth(profile);
    if (!token) return;

    const { exp } = decodeJwtPayload(token) as { exp?: number };
    const storedCreds = readCredentials(profile);
    const apiClient = storedCreds?.apiClient ?? (!storedCreds ? envClientCredentials() : undefined);
    const identity = apiClient
      ? { authType: 'api-client', clientId: apiClient.clientId }
      : { email: (await fetchUserEmail(token)) ?? 'unknown' };

    print({
      data: {
        ...identity,
        organization: extractOrganization(token) ?? 'unknown',
        region: extractRegion(token),
        workspace: extractWorkspace(token) ?? 'unknown',
        expires: exp ? new Date(exp * 1000).toISOString() : 'unknown',
        profile: profile ?? 'default',
      },
      flags: extractFlags(argv),
    });
  }),
};
