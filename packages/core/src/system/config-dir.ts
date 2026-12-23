import { chmodSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { CONFIG_DIR_ENV } from '@spotify-confidence/shared-kernel';
import { env } from './env.js';
import { homeDir } from './home-dir.js';

export function getConfigDir(): string {
  return env(CONFIG_DIR_ENV) ?? join(homeDir(), '.config', 'confidence');
}

export function ensureDir(dir: string): void {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  chmodSync(dir, 0o700);
}
