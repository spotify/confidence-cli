import { existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tryReadJsonFile, writePrivateJsonFile } from '../../system/json-file.js';
import { profileDir } from './paths.js';

/** A device sign-in that may be finished by a later process. */
export type PendingDevice = {
  deviceCode: string;
  interval: number;
  nextPollAt?: number;
  expiresAt: number;
};

function pendingPath(profile?: string): string {
  return join(profileDir(profile), 'pending-device.json');
}

export function readPendingDevice(profile?: string): PendingDevice | undefined {
  return tryReadJsonFile<PendingDevice>(pendingPath(profile));
}

export function writePendingDevice(pending: PendingDevice, profile?: string): void {
  writePrivateJsonFile(pendingPath(profile), pending);
}

export function clearPendingDevice(profile?: string): void {
  const path = pendingPath(profile);
  if (existsSync(path)) unlinkSync(path);
}
