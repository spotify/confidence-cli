import { join } from 'node:path';
import { homeDir } from '../../system/home-dir.js';

export function globalConfigPath(): string {
  return join(homeDir(), '.cursor', 'mcp.json');
}

export function cliConfigPath(projectDir: string): string {
  return join(projectDir, '.cursor', 'cli.json');
}
