import { readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { ensureDir } from './config-dir.js';

/**
 * Reads and parses a JSON file. Returns `undefined` only when the file does not exist;
 * an unreadable or malformed file throws so callers never overwrite it with defaults.
 */
export function readJsonFile<T>(path: string): T | undefined {
  let raw: string;
  try {
    raw = readFileSync(path, 'utf-8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }

  try {
    return JSON.parse(raw) as T;
  } catch (err) {
    throw new Error(`${path} is not valid JSON. Fix or remove the file and try again.`, {
      cause: err,
    });
  }
}

/**
 * Reads a JSON file for read-only use: a missing, unreadable or malformed file is
 * treated as absent. Use `readJsonFile` before writing, so a bad file is never clobbered.
 */
export function tryReadJsonFile<T>(path: string): T | undefined {
  try {
    return readJsonFile<T>(path);
  } catch {
    return undefined;
  }
}

/** Writes JSON readable only by the current user, creating its directory if needed. */
export function writePrivateJsonFile(path: string, value: unknown): void {
  ensureDir(dirname(path));
  writeFileSync(path, JSON.stringify(value, null, 2), { encoding: 'utf-8', mode: 0o600 });
}
