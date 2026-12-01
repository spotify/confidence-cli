import { join } from 'node:path';
import { homedir } from 'node:os';

export function globalConfigPath(): string {
  return join(homedir(), '.grok', 'config.toml');
}

export function projectConfigPath(projectDir: string): string {
  return join(projectDir, '.grok', 'config.toml');
}
