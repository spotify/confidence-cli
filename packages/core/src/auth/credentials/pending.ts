import { closeSync, existsSync, openSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ensureDir } from '../../system/config-dir.js';
import { tryReadJsonFile, writePrivateJsonFile } from '../../system/json-file.js';
import { profileDir } from './paths.js';

/** A device sign-in that may be finished by a later process. */
export type PendingDevice = {
  deviceCode: string;
  interval: number;
  nextPollAt?: number;
  expiresAt: number;
};

/**
 * A lock older than this was left by a process that died while holding it: a live process holds
 * it for well under a millisecond. Waiting blocks the process, so it stays short.
 */
const STALE_LOCK_MS = 1_000;
const LOCK_RETRY_MS = 5;
const LOCK_ATTEMPTS = 250;

function pendingPath(profile?: string): string {
  return join(profileDir(profile), 'pending-device.json');
}

function pause(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function isStale(lock: string): boolean {
  try {
    return Date.now() - statSync(lock).mtimeMs > STALE_LOCK_MS;
  } catch {
    return false;
  }
}

/**
 * Runs `fn` while holding the profile's pending-code lock, so another `confidence` process can't
 * replace or delete the code between this process reading it and changing it.
 */
function withPendingLock<T>(profile: string | undefined, fn: () => T): T {
  const lock = `${pendingPath(profile)}.lock`;
  ensureDir(profileDir(profile));
  for (let attempt = 0; ; attempt++) {
    try {
      closeSync(openSync(lock, 'wx', 0o600));
      break;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
      if (isStale(lock)) rmSync(lock, { force: true });
      else if (attempt >= LOCK_ATTEMPTS) {
        throw new Error(`${lock} is locked by another process.`, { cause: err });
      } else pause(LOCK_RETRY_MS);
    }
  }
  try {
    return fn();
  } finally {
    rmSync(lock, { force: true });
  }
}

function isOwnedBy(profile: string | undefined, deviceCode: string): boolean {
  return readPendingDevice(profile)?.deviceCode === deviceCode;
}

export function readPendingDevice(profile?: string): PendingDevice | undefined {
  return tryReadJsonFile<PendingDevice>(pendingPath(profile));
}

/** Starts a sign-in: its code replaces any earlier one of the profile. */
export function writePendingDevice(pending: PendingDevice, profile?: string): void {
  withPendingLock(profile, () => writePrivateJsonFile(pendingPath(profile), pending));
}

/**
 * Saves a sign-in's progress if its code is still the profile's pending one.
 * Returns `false` when a newer sign-in or a logout replaced it; nothing is written then.
 */
export function updatePendingDevice(pending: PendingDevice, profile?: string): boolean {
  return withPendingLock(profile, () => {
    if (!isOwnedBy(profile, pending.deviceCode)) return false;
    writePrivateJsonFile(pendingPath(profile), pending);
    return true;
  });
}

/**
 * Removes the profile's pending code. With `deviceCode`, only that sign-in's code is removed,
 * so a finished or failed sign-in never removes a newer one.
 */
export function clearPendingDevice(profile?: string, deviceCode?: string): void {
  const path = pendingPath(profile);
  if (!existsSync(path)) return;
  withPendingLock(profile, () => {
    if (deviceCode !== undefined && !isOwnedBy(profile, deviceCode)) return;
    rmSync(path, { force: true });
  });
}
