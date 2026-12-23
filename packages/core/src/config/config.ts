import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONFIG_FILE } from '@spotify-confidence/shared-kernel';
import { ensureDir, getConfigDir } from '../system/config-dir.js';
import { readJsonFile, tryReadJsonFile } from '../system/json-file.js';

type ConfigKey = 'project' | 'environment' | 'output' | 'profile' | 'ide' | 'telemetry';

type Config = Partial<Record<ConfigKey, string>>;

const VALID_KEYS: readonly ConfigKey[] = [
  'project',
  'environment',
  'output',
  'profile',
  'ide',
  'telemetry',
];

const BOOLEAN_KEYS: readonly ConfigKey[] = ['telemetry'];

function configPath(): string {
  return join(getConfigDir(), CONFIG_FILE);
}

export function readConfig(): Config {
  return readJsonFile<Config>(configPath()) ?? {};
}

function writeConfig(config: Config): void {
  const path = configPath();
  ensureDir(join(path, '..'));
  writeFileSync(path, JSON.stringify(config, null, 2), { encoding: 'utf-8', mode: 0o600 });
}

export function getConfigValue(key: string): string | undefined {
  validateKey(key);
  return (tryReadJsonFile<Config>(configPath()) ?? {})[key as ConfigKey];
}

export function setConfigValue(key: string, value: string): void {
  validateKey(key);
  if (BOOLEAN_KEYS.includes(key) && value !== 'true' && value !== 'false') {
    throw new Error(`Config key "${key}" must be true or false.`);
  }
  const config = readConfig();
  config[key as ConfigKey] = value;
  writeConfig(config);
}

export function resetConfig(): void {
  writeConfig({});
}

export function isValidKey(key: string): key is ConfigKey {
  return VALID_KEYS.includes(key as ConfigKey);
}

export function validKeys(): readonly string[] {
  return VALID_KEYS;
}

function validateKey(key: string): asserts key is ConfigKey {
  if (!isValidKey(key)) {
    throw new Error(`Unknown config key "${key}". Valid keys: ${VALID_KEYS.join(', ')}`);
  }
}
