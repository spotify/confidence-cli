import { AUTH_TOKEN_PATH } from '@spotify-confidence/shared-kernel';
import { authBaseUrl, SESSION_EXPIRED_ERR } from './constants.js';

export type TokenResponse = {
  access_token: string;
  refresh_token?: string;
};

export type OAuthError = { error?: string; error_description?: string };

const REQUEST_TIMEOUT_MS = 15000;

/** Every Auth0 form POST: refuses redirects and gives up after 15 seconds. */
export function postAuthForm(
  path: string,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<Response> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  return fetch(`${authBaseUrl()}${path}`, {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
}

export async function readOAuthBody<T = object>(res: Response): Promise<Partial<T> & OAuthError> {
  return (await res.json().catch(() => ({}))) as Partial<T> & OAuthError;
}

export function oauthFailure(what: string, res: Response, body: OAuthError): Error {
  return new Error(
    `${what} (${res.status}): ${body.error_description ?? body.error ?? res.statusText}`,
  );
}

export async function refreshTokens(opts: {
  clientId: string;
  refreshToken: string;
}): Promise<TokenResponse> {
  const response = await postAuthForm(
    AUTH_TOKEN_PATH,
    { grant_type: 'refresh_token', client_id: opts.clientId, refresh_token: opts.refreshToken },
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
