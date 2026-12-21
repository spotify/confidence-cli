import { readCredentials } from '../credentials/index.js';
import { SessionExpiredError } from '../errors.js';
import { WEB_APP_CLIENT_ID } from './constants.js';
import { refreshTokens } from './exchange.js';
import { saveSession, type AuthResult } from './tokens.js';

export async function refreshAccessToken(profile?: string): Promise<AuthResult> {
  const creds = readCredentials(profile);
  if (!creds?.refreshToken) {
    throw new SessionExpiredError('No refresh token available');
  }

  const clientId = creds.clientId ?? WEB_APP_CLIENT_ID;
  const data = await refreshTokens({
    clientId,
    refreshToken: creds.refreshToken,
  });
  data.refresh_token ??= creds.refreshToken;
  return saveSession(data, clientId, profile);
}
