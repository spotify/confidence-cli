import { join } from 'node:path';
import { homeDir } from '../../system/home-dir.js';

export function globalConfigPath(): string {
  return join(homeDir(), '.codex', 'config.toml');
}

export function projectConfigPath(projectDir: string): string {
  return join(projectDir, '.codex', 'config.toml');
}
