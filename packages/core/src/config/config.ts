import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONFIG_FILE } from '@spotify-confidence/shared-kernel';
import { ensureDir, getConfigDir } from '../system/config-dir.js';
import { readJsonFile, tryReadJsonFile } from '../system/json-file.js';

const anyValue = () => true;
const trueOrFalse = (value: string) => value === 'true' || value === 'false';

const KEYS = {
  project: anyValue,
  environment: anyValue,
  output: anyValue,
  profile: anyValue,
  ide: anyValue,
  telemetry: trueOrFalse,
} satisfies Record<string, (value: string) => boolean>;

type ConfigKey = keyof typeof KEYS;

type Config = Partial<Record<ConfigKey, string>>;

const VALID_KEYS = Object.keys(KEYS) as ConfigKey[];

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
  if (!KEYS[key](value)) {
    throw new Error(`Invalid value "${value}" for config key "${key}".`);
  }
  const config = readConfig();
  config[key as ConfigKey] = value;
  writeConfig(config);
}

/** Keeps the telemetry choice: it is consent, not a preference, so a reset must not undo it. */
export function resetConfig(): void {
  const { telemetry } = readConfig();
  writeConfig(telemetry === undefined ? {} : { telemetry });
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
