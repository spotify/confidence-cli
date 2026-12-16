import { existsSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ensureDir } from '../../system/config-dir.js';
import { tryReadJsonFile } from '../../system/json-file.js';
import { credentialsPath } from './paths.js';

/** A device sign-in started by `confidence login --no-wait` and finished by a later process. */
export type PendingDevice = {
  deviceCode: string;
  interval: number;
  expiresAt: number;
};

function pendingPath(profile?: string): string {
  return join(dirname(credentialsPath(profile)), 'pending-device.json');
}

export function readPendingDevice(profile?: string): PendingDevice | undefined {
  return tryReadJsonFile<PendingDevice>(pendingPath(profile));
}

export function writePendingDevice(pending: PendingDevice, profile?: string): void {
  const path = pendingPath(profile);
  ensureDir(dirname(path));
  writeFileSync(path, JSON.stringify(pending), { encoding: 'utf-8', mode: 0o600 });
}

export function clearPendingDevice(profile?: string): void {
  const path = pendingPath(profile);
  if (existsSync(path)) unlinkSync(path);
}
