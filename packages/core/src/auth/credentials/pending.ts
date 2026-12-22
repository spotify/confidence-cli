import { randomUUID } from 'node:crypto';
import {
  existsSync,
  linkSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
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
 * A lock older than this was left by a process that died or froze while holding it: a running
 * process holds it for well under a millisecond. Waiting blocks the process, so it stays short.
 */
const STALE_LOCK_MS = 1_000;
const LOCK_RETRY_MS = 5;
/** Any lock is stale by then, so this only ends the wait when its mtime lies in the future. */
const LOCK_TIMEOUT_MS = 2 * STALE_LOCK_MS;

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

/** Takes the lock and returns true, or returns false when another process holds it. */
function tryLock(lock: string, id: string): boolean {
  try {
    writeFileSync(lock, id, { flag: 'wx', mode: 0o600 });
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw err;
  }
}

/**
 * Clears a stale lock. It is renamed away rather than deleted, so when two waiters find the same
 * stale lock only one clears it. A live lock moved by mistake is put back, unless another process
 * locked in that instant: then two processes run at once, as when a holder freezes past the stale
 * time. Both only rewrite the whole file, so the last write wins.
 */
function clearStaleLock(lock: string, id: string): void {
  const moved = `${lock}.${id}`;
  try {
    renameSync(lock, moved);
  } catch {
    return;
  }
  if (!isStale(moved)) {
    try {
      linkSync(moved, lock);
    } catch {
      // Another process took the lock meanwhile; the one we moved is no longer needed.
    }
  }
  rmSync(moved, { force: true });
}

/** Removes the lock only if it is still ours: a process frozen past the stale time may have lost it. */
function unlock(lock: string, id: string): void {
  try {
    if (readFileSync(lock, 'utf8') === id) rmSync(lock, { force: true });
  } catch {
    // Already gone.
  }
}

/**
 * Runs `fn` while holding the profile's pending-code lock, so another `confidence` process can't
 * replace or delete the code between this process reading it and changing it.
 */
function withPendingLock<T>(profile: string | undefined, fn: () => T): T {
  const lock = `${pendingPath(profile)}.lock`;
  const id = randomUUID();
  const deadline = Date.now() + LOCK_TIMEOUT_MS;
  ensureDir(profileDir(profile));
  while (!tryLock(lock, id)) {
    if (isStale(lock)) clearStaleLock(lock, id);
    else if (Date.now() > deadline) throw new Error(`${lock} is locked by another process.`);
    else pause(LOCK_RETRY_MS);
  }
  try {
    return fn();
  } finally {
    unlock(lock, id);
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
