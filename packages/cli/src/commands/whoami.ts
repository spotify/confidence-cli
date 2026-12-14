import {
  decodeJwtPayload,
  env,
  envClientCredentials,
  extractRegion,
  fetchUserEmail,
  extractOrganization,
  extractWorkspace,
  readCredentials,
} from '@spotify-confidence/core';
import { ENV_VARS } from '@spotify-confidence/shared-kernel';
import { print, extractFlags } from '@output/index.js';
import { requireAuth, safely } from '@utils/index.js';

function activeClientId(token: string, profile?: string): string | undefined {
  if (token === env(ENV_VARS.token)) return undefined;
  const stored = readCredentials(profile);
  if (stored?.accessToken === token) return stored.apiClient?.clientId;
  return envClientCredentials()?.clientId;
}

export const whoamiCommand = {
  command: 'whoami',
  describe: 'Show current user, org, region, and token expiry',
  handler: safely(async function whoami(argv) {
    const profile = argv.profile as string | undefined;
    const token = await requireAuth(profile);
    if (!token) return;

    const { exp } = decodeJwtPayload(token) as { exp?: number };
    const clientId = activeClientId(token, profile);
    const identity = clientId
      ? { authType: 'api-client', clientId }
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
