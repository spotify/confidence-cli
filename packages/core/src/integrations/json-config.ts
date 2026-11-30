import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

type JsonConfig = Record<string, unknown>;

export function readJsonConfig<T extends object = JsonConfig>(configPath: string): T | null {
  if (!existsSync(configPath)) return null;
  try {
    return JSON.parse(readFileSync(configPath, 'utf-8')) as T;
  } catch {
    return null;
  }
}

export function readOrCreateJsonConfig<T extends object = JsonConfig>(configPath: string): T {
  const existing = readJsonConfig<T>(configPath);
  if (existing) return existing;

  if (!existsSync(configPath)) {
    mkdirSync(join(configPath, '..'), { recursive: true });
  }

  return {} as T;
}

export function writeJsonConfig(configPath: string, config: object): void {
  writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n', 'utf-8');
}
