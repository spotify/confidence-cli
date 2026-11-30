import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONFIG_FILE, CREDENTIALS_FILE } from '@spotify-confidence/shared-kernel';

const FILE_CONFIG = { encoding: 'utf-8', mode: 0o600 } as const;

export const TEST_REFRESH_TOKEN = 'test-refresh-token';

export type Credentials = {
  accessToken: string;
  refreshToken?: string;
};

export function writeCredentials(configDir: string, creds: Credentials): void {
  mkdirSync(configDir, { recursive: true });
  writeFileSync(join(configDir, CREDENTIALS_FILE), JSON.stringify(creds, null, 2), FILE_CONFIG);
}

export function writeConfig(configDir: string, values: Record<string, string>): void {
  mkdirSync(configDir, { recursive: true });
  writeFileSync(join(configDir, CONFIG_FILE), JSON.stringify(values, null, 2), FILE_CONFIG);
}
