import { ENV_VARS, type Region } from '@spotify-confidence/shared-kernel';
import { env } from '../../system/env.js';
import { readCredentials, writeCredentials } from '../credentials/index.js';
import { extractRegion, extractOrganization, extractWorkspace } from '../jwt.js';
import type { TokenResponse } from './exchange.js';

export type AuthResult = {
  accessToken: string;
  refreshToken?: string;
  region: Region;
  workspace?: string;
};

export function persistTokens(accessToken: string, refreshToken?: string, profile?: string): void {
  const organization = extractOrganization(accessToken);
  writeCredentials({ accessToken, refreshToken, organization }, profile);
}

export function toAuthResult(data: TokenResponse): AuthResult {
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    region: extractRegion(data.access_token),
    workspace: extractWorkspace(data.access_token),
  };
}

export function resolveOrganization(profile?: string): string | undefined {
  const override = env(ENV_VARS.organization);
  if (override) return override;
  return readCredentials(profile)?.organization;
}
