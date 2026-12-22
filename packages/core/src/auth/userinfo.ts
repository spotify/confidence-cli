import { AUTH_USERINFO_PATH } from '@spotify-confidence/shared-kernel';
import { withTimeout } from '../system/timeout.js';
import { authBaseUrl } from './authenticate/constants.js';
import { bearerAuthorization } from './bearer.js';
import { decodeJwtPayload } from './jwt.js';

const USERINFO_TIMEOUT_MS = 10_000;

export type UserInfo = {
  email?: string;
  emailVerified?: boolean;
};

function pick(claims: { email?: unknown; email_verified?: unknown }): UserInfo {
  return {
    email: typeof claims.email === 'string' ? claims.email : undefined,
    emailVerified: typeof claims.email_verified === 'boolean' ? claims.email_verified : undefined,
  };
}

/**
 * The logged-in user's email and whether it's verified. Confidence access tokens don't
 * carry these claims, so they come from the OAuth `/userinfo` endpoint, falling back to
 * the token's own claims when that endpoint can't be reached.
 */
export async function fetchUserInfo(token: string, signal?: AbortSignal): Promise<UserInfo> {
  const fromToken = (): UserInfo => pick(decodeJwtPayload(token) as Record<string, unknown>);
  try {
    const res = await fetch(`${authBaseUrl()}${AUTH_USERINFO_PATH}`, {
      headers: { authorization: bearerAuthorization(token) },
      signal: withTimeout(USERINFO_TIMEOUT_MS, signal),
    });
    if (!res.ok) return fromToken();
    const fromServer = pick((await res.json()) as Record<string, unknown>);
    if (fromServer.email !== undefined && fromServer.emailVerified !== undefined) {
      return fromServer;
    }
    const claims = fromToken();
    return {
      email: fromServer.email ?? claims.email,
      emailVerified: fromServer.emailVerified ?? claims.emailVerified,
    };
  } catch {
    if (signal?.aborted) throw signal.reason;
    return fromToken();
  }
}
