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
  const { organization } = readClaims(data.access_token);
  writeCredentials(
    { accessToken: data.access_token, refreshToken: data.refresh_token, organization, clientId },
    profile,
  );
  return toAuthResult(data);
}

export function toAuthResult(data: TokenResponse): AuthResult {
  const { region, workspace } = readClaims(data.access_token);
  return { accessToken: data.access_token, region, workspace };
}
