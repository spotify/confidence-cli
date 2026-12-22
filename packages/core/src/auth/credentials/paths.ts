import { join } from 'node:path';
import { CREDENTIALS_FILE } from '@spotify-confidence/shared-kernel';
import { getConfigDir } from '../../system/config-dir.js';

const VALID_PROFILE = /^[a-z0-9_-]+$/;

export function validateProfile(profile?: string): void {
  if (!profile) return;
  if (!VALID_PROFILE.test(profile)) {
    throw new Error(`Only lowercase letters, digits, hyphens, and underscores are allowed.`);
  }
}

/** Where a profile's files live; the default profile uses the config directory itself. */
export function profileDir(profile?: string): string {
  const base = getConfigDir();
  if (!profile) return base;
  validateProfile(profile);
  return join(base, 'profiles', profile);
}

export function credentialsPath(profile?: string): string {
  return join(profileDir(profile), CREDENTIALS_FILE);
}
