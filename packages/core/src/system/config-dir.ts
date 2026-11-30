import { chmodSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { env } from './env.js';

export function getConfigDir(): string {
  return env('CONFIDENCE_CONFIG_DIR') ?? join(homedir(), '.config', 'confidence');
}

export function ensureDir(dir: string): void {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  chmodSync(dir, 0o700);
}
