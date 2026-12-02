import { AUTH_USERINFO_PATH } from '@spotify-confidence/shared-kernel';
import { authBaseUrl } from './authenticate/constants.js';
import { bearerAuthorization } from './bearer.js';
import { decodeJwtPayload } from './jwt.js';

/**
 * The signed-in user's email. Confidence access tokens don't carry an `email`
 * claim, so it comes from the OAuth `/userinfo` endpoint, falling back to the
 * token's own claim when that endpoint can't be reached.
 */
export async function fetchUserEmail(
  token: string,
  signal?: AbortSignal,
): Promise<string | undefined> {
  try {
    const res = await fetch(`${authBaseUrl()}${AUTH_USERINFO_PATH}`, {
      headers: { authorization: bearerAuthorization(token) },
      signal,
    });
    if (res.ok) {
      const { email } = (await res.json()) as { email?: unknown };
      if (typeof email === 'string') return email;
    }
  } catch {
    // Offline or auth server down: fall back to the token claim.
  }
  const { email } = decodeJwtPayload(token) as { email?: unknown };
  return typeof email === 'string' ? email : undefined;
}
