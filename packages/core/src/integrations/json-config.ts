import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { readJsonFile } from '../system/json-file.js';

type JsonConfig = Record<string, unknown>;

export function readJsonConfig<T extends object = JsonConfig>(configPath: string): T | undefined {
  return readJsonFile<T>(configPath);
}

export function readOrCreateJsonConfig<T extends object = JsonConfig>(configPath: string): T {
  const existing = readJsonFile<T>(configPath);
  if (existing) return existing;

  mkdirSync(dirname(configPath), { recursive: true });
  return {} as T;
}

export function writeJsonConfig(configPath: string, config: object): void {
  writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n', 'utf-8');
}
