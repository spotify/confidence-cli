import { type Region } from '@spotify-confidence/shared-kernel';
import { writeCredentials } from '../credentials/index.js';
import { readClaims } from '../jwt.js';
import type { TokenResponse } from './exchange.js';

export type AuthResult = {
  accessToken: string;
  region: Region;
  workspace?: string;
};

export function saveSession(data: TokenResponse, clientId: string, profile?: string): AuthResult {
  const { organization, ...result } = authClaims(data);
  writeCredentials(
    { accessToken: data.access_token, refreshToken: data.refresh_token, organization, clientId },
    profile,
  );
  return result;
}

function authClaims(data: TokenResponse) {
  const { region, workspace, organization } = readClaims(data.access_token);
  return { accessToken: data.access_token, region, workspace, organization };
}

export function toAuthResult(data: TokenResponse): AuthResult {
  const { organization: _, ...result } = authClaims(data);
  return result;
}
