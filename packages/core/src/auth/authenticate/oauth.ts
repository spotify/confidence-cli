import { readCredentials } from '../credentials/index.js';
import { WEB_APP_CLIENT_ID, SESSION_EXPIRED_ERR } from './constants.js';
import { refreshTokens } from './exchange.js';
import { persistTokens, toAuthResult, type AuthResult } from './tokens.js';

export type { AuthResult };

export async function refreshAccessToken(profile?: string): Promise<AuthResult> {
  const creds = readCredentials(profile);
  if (!creds?.refreshToken) {
    throw new Error('No refresh token available', { cause: SESSION_EXPIRED_ERR });
  }

  const clientId = creds.clientId ?? WEB_APP_CLIENT_ID;
  const data = await refreshTokens({
    clientId,
    refreshToken: creds.refreshToken,
    scope: creds.scope,
  });
  data.refresh_token ??= creds.refreshToken;
  persistTokens(data, clientId, profile, creds.scope);
  return toAuthResult(data);
}
