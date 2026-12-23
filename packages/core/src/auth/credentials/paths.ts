import { join } from 'node:path';
import { CREDENTIALS_FILE } from '@spotify-confidence/shared-kernel';
import { getConfigDir } from '../../system/config-dir.js';

const VALID_PROFILE = /^[a-z0-9_-]+$/;

/** Where a profile's files live; the default profile uses the config directory itself. */
export function profileDir(profile?: string): string {
  const base = getConfigDir();
  if (!profile) return base;
  if (!VALID_PROFILE.test(profile)) {
    throw new Error(
      `Invalid profile name "${profile}". Only lowercase letters, digits, hyphens, and underscores are allowed.`,
    );
  }
  return join(base, 'profiles', profile);
}

export function credentialsPath(profile?: string): string {
  return join(profileDir(profile), CREDENTIALS_FILE);
}
