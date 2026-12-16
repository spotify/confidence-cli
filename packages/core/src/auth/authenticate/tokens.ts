import { type Region } from '@spotify-confidence/shared-kernel';
import { writeCredentials } from '../credentials/index.js';
import { extractRegion, extractOrganization, extractWorkspace } from '../jwt.js';
import type { TokenResponse } from './exchange.js';

export type AuthResult = {
  accessToken: string;
  region: Region;
  workspace?: string;
};

export function saveSession(data: TokenResponse, clientId: string, profile?: string): AuthResult {
  const accessToken = data.access_token;
  writeCredentials(
    {
      accessToken,
      refreshToken: data.refresh_token,
      organization: extractOrganization(accessToken),
      clientId,
    },
    profile,
  );
  return toAuthResult(data);
}

export function toAuthResult(data: TokenResponse): AuthResult {
  return {
    accessToken: data.access_token,
    region: extractRegion(data.access_token),
    workspace: extractWorkspace(data.access_token),
  };
}
