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
  return authResultFromToken(data.access_token);
}

export function authResultFromToken(accessToken: string): AuthResult {
  const { region, workspace } = readClaims(accessToken);
  return { accessToken, region, workspace };
}
