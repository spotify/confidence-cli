import { AUTH_TOKEN_PATH } from '@spotify-confidence/shared-kernel';
import { authBaseUrl, SESSION_EXPIRED_ERR } from './constants.js';

export type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  token_type: string;
  expires_in: number;
};

function postToken(params: Record<string, string>, signal?: AbortSignal): Promise<Response> {
  return fetch(`${authBaseUrl()}${AUTH_TOKEN_PATH}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
    signal,
  });
}

export async function refreshTokens(opts: {
  clientId: string;
  refreshToken: string;
  scope?: string;
}): Promise<TokenResponse> {
  const response = await postToken(
    {
      grant_type: 'refresh_token',
      client_id: opts.clientId,
      refresh_token: opts.refreshToken,
      ...(opts.scope ? { scope: opts.scope } : {}),
    },
    AbortSignal.timeout(10000),
  );

  if (!response.ok) {
    const text = await response.text();
    if (isSessionExpired(response.status, text)) {
      throw new Error('Session expired', { cause: SESSION_EXPIRED_ERR });
    }
    throw new Error(`Token refresh failed: ${response.status} ${text}`);
  }

  return (await response.json()) as TokenResponse;
}

/**
 * Auth0 rejects an expired, revoked or reused refresh token with `invalid_grant`
 * (as 400, 401 or 403 for a revoked or reused one); any of those means logging in again.
 */
function isSessionExpired(status: number, body: string): boolean {
  if (status === 400 || status === 401) return true;
  try {
    return (JSON.parse(body) as { error?: unknown }).error === 'invalid_grant';
  } catch {
    return false;
  }
}
