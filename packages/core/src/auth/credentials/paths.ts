import { dirname, join } from 'node:path';
import { CREDENTIALS_FILE } from '@spotify-confidence/shared-kernel';
import { getConfigDir } from '../../system/config-dir.js';

const VALID_PROFILE = /^[a-z0-9_-]+$/;

export function credentialsPath(profile?: string): string {
  const base = getConfigDir();

  if (profile) {
    if (!VALID_PROFILE.test(profile)) {
      throw new Error(`Only lowercase letters, digits, hyphens, and underscores are allowed.`);
    }
    return join(base, 'profiles', profile, CREDENTIALS_FILE);
  }

  return join(base, CREDENTIALS_FILE);
}

export function pendingPath(profile?: string): string {
  return join(dirname(credentialsPath(profile)), 'pending-device.json');
}
