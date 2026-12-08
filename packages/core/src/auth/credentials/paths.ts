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

/** The folder holding a profile's credentials, and any other per-login state. */
export function credentialsDir(profile?: string): string {
  return dirname(credentialsPath(profile));
}
