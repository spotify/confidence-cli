import {
  decodeJwtPayload,
  extractRegion,
  extractOrganization,
  extractWorkspace,
} from '@spotify-confidence/core';
import { print, extractFlags } from '@output/index.js';
import { requireAuth, stringArg } from '@utils/index.js';

export const whoamiCommand = {
  command: 'whoami',
  describe: 'Show current user, org, region, and token expiry',
  async handler(argv: Record<string, unknown>) {
    const profile = stringArg(argv, 'profile');
    const token = await requireAuth(profile);
    if (!token) return;

    const { email, exp } = decodeJwtPayload(token) as { email?: string; exp?: number };

    print({
      data: {
        email: email ?? 'unknown',
        organization: extractOrganization(token) ?? 'unknown',
        region: extractRegion(token),
        workspace: extractWorkspace(token) ?? 'unknown',
        expires: exp ? new Date(exp * 1000).toISOString() : 'unknown',
        profile: profile ?? 'default',
      },
      columns: [
        { key: 'key', header: 'Field', width: 14 },
        { key: 'value', header: 'Value' },
      ],
      flags: extractFlags(argv),
    });
  },
};
