import { join } from 'node:path';
import { homeDir } from '../../system/home-dir.js';

export function globalConfigPath(): string {
  return join(homeDir(), '.claude.json');
}

export function localSettingsPath(projectDir: string): string {
  return join(projectDir, '.claude', 'settings.local.json');
}
