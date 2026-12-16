import { writeFileSync, existsSync, unlinkSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Credentials } from '@spotify-confidence/shared-kernel';
import { ensureDir } from '../../system/config-dir.js';
import { tryReadJsonFile } from '../../system/json-file.js';
import { clearPendingDevice } from './pending.js';
import { credentialsPath, profileDir } from './paths.js';

export type { Credentials };

/** A malformed credentials file reads as "not logged in"; logging in rewrites it. */
export function readCredentials(profile?: string): Credentials | null {
  return tryReadJsonFile<Credentials>(credentialsPath(profile)) ?? null;
}

export function writeCredentials(creds: Credentials, profile?: string): void {
  const path = credentialsPath(profile);
  ensureDir(join(path, '..'));
  writeFileSync(path, JSON.stringify(creds, null, 2), { encoding: 'utf-8', mode: 0o600 });
}

/** Signs the profile out: its session and any device sign-in still waiting for approval. */
export function clearTokens(profile?: string): void {
  const path = credentialsPath(profile);
  clearPendingDevice(profile);
  if (existsSync(path)) unlinkSync(path);
  if (!profile) return;

  try {
    rmdirSync(profileDir(profile));
  } catch (err) {
    // A profile dir with other files in it is left in place
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== 'ENOTEMPTY' && code !== 'ENOENT') throw err;
  }
}
