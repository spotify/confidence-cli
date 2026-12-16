import {
  loadValidToken,
  refreshAccessToken,
  hasExpiredSession,
  hasMalformedToken,
  authenticateWithDevice,
  isInteractive,
  type StoredToken,
} from '@spotify-confidence/core';
import { authCommand, loginFailure, printDevicePrompt } from '@output/auth.js';
import { markFailed, error } from '@output/index.js';

/** Loads the stored token, refreshing it when it has expired. */
async function tryLoadAuthToken(profile?: string): Promise<StoredToken> {
  const stored = loadValidToken(profile);
  if (!stored.expired) return stored;

  try {
    const refreshed = await refreshAccessToken(profile);
    return { token: refreshed.accessToken, expired: false };
  } catch (err) {
    if (hasMalformedToken(err)) return { token: null, expired: false };
    if (hasExpiredSession(err)) return { token: null, expired: true };
    throw err;
  }
}

function failNotAuthenticated(expired: boolean, profile?: string): null {
  const login = authCommand('login', profile);
  markFailed(
    expired
      ? `Token expired. Run "${login}" to re-authenticate.`
      : `Not logged in. Run "${login}" first.`,
  );
  return null;
}

/** Loads a stored token without ever opening a browser; fails when none is usable. */
export async function requireAuth(profile?: string): Promise<string | null> {
  const { token, expired } = await tryLoadAuthToken(profile);
  return token ?? failNotAuthenticated(expired, profile);
}

/**
 * Returns a usable token: the stored one (refreshed if needed), or a fresh one from a
 * browser login when interactive (or always, with `loginWhenNonInteractive`).
 * `forceLogin` skips the stored token. Reports any failure itself and returns null,
 * so callers only need to stop.
 */
export async function tryResolveAuth(
  profile?: string,
  opts?: { forceLogin?: boolean; loginWhenNonInteractive?: boolean },
): Promise<string | null> {
  try {
    if (!opts?.forceLogin) {
      const loaded = await tryLoadAuthToken(profile);
      if (loaded.token) return loaded.token;
      if (!isInteractive() && !opts?.loginWhenNonInteractive) {
        return failNotAuthenticated(loaded.expired, profile);
      }
      if (loaded.expired) error('Session expired.');
    }

    const result = await authenticateWithDevice({
      profile,
      onPrompt: (auth) => printDevicePrompt(auth, error),
    });
    return result.accessToken;
  } catch (err) {
    markFailed(loginFailure(err, profile));
    return null;
  }
}

export function withAuth(
  fn: (argv: Record<string, unknown>, token: string) => Promise<void>,
): (argv: Record<string, unknown>) => Promise<void> {
  return async (argv) => {
    const token = await tryResolveAuth(argv.profile as string | undefined);
    if (!token) return;

    await fn(argv, token);
  };
}
