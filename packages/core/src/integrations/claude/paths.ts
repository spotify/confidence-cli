import { join } from 'node:path';
import { homedir } from 'node:os';

export function globalConfigPath(): string {
  return join(homedir(), '.claude.json');
}

export function localSettingsPath(projectDir: string): string {
  return join(projectDir, '.claude', 'settings.local.json');
}
