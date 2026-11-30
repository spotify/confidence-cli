import { writeFileSync, readFileSync, existsSync, unlinkSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';
import { ensureDir } from '../../system/config-dir.js';
import { credentialsPath } from './paths.js';

export type Credentials = {
  accessToken: string;
  refreshToken?: string;
  organization?: string;
};

export function readCredentials(profile?: string): Credentials | null {
  const path = credentialsPath(profile);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf-8')) as Credentials;
  } catch {
    return null;
  }
}

export function writeCredentials(creds: Credentials, profile?: string): void {
  const path = credentialsPath(profile);
  ensureDir(join(path, '..'));
  writeFileSync(path, JSON.stringify(creds, null, 2), { encoding: 'utf-8', mode: 0o600 });
}

export function clearTokens(profile?: string): void {
  const path = credentialsPath(profile);
  if (!existsSync(path)) return;
  unlinkSync(path);
  if (!profile) return;

  try {
    rmdirSync(join(path, '..'));
  } catch (err) {
    // A profile dir with other files in it is left in place
    if ((err as NodeJS.ErrnoException).code !== 'ENOTEMPTY') throw err;
  }
}
