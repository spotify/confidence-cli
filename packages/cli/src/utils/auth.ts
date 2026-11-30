import {
  loadPersistedToken,
  isValidToken,
  decodeJwtPayload,
  refreshAccessToken,
  hasExpiredSession,
  hasMalformedToken,
  authenticate,
  isInteractive,
  type AuthResult,
} from '@spotify-confidence/core';
import { fail, hint } from '@output/index.js';

type LoadTokenResult = {
  token: string | null;
  expired: boolean;
};

export async function tryLoadAuthToken(profile?: string): Promise<LoadTokenResult> {
  const token = loadPersistedToken(profile);
  if (!token) return { token: null, expired: false };
  if (isValidToken(token)) return { token, expired: false };

  try {
    decodeJwtPayload(token);
    const refreshed = await refreshAccessToken(profile);
    return { token: refreshed.accessToken, expired: false };
  } catch (err) {
    if (hasMalformedToken(err)) return { token: null, expired: false };
    if (hasExpiredSession(err)) return { token: null, expired: true };
    throw err;
  }
}

function failNotAuthenticated(expired: boolean): null {
  fail(
    expired
      ? 'Token expired. Run "confidence login" to re-authenticate.'
      : 'Not logged in. Run "confidence login" first.',
  );
  return null;
}

/** Loads a stored token without ever opening a browser; fails when none is usable. */
export async function requireAuth(profile?: string): Promise<string | null> {
  const { token, expired } = await tryLoadAuthToken(profile);
  return token ?? failNotAuthenticated(expired);
}

export async function browserLogin(
  profile: string | undefined,
  prompt: string,
): Promise<AuthResult> {
  hint(prompt);
  return authenticate({
    mode: 'login',
    profile,
    onUrl: (url) => hint(`If the browser did not open, visit:\n${url}`),
  });
}

export async function tryResolveAuth(profile?: string): Promise<string | null> {
  try {
    const loaded = await tryLoadAuthToken(profile);
    if (loaded.token) return loaded.token;
    if (!isInteractive()) return failNotAuthenticated(loaded.expired);

    const result = await browserLogin(
      profile,
      loaded.expired
        ? 'Session expired. Opening browser to re-authenticate... (Ctrl+C to cancel)'
        : 'Not logged in to Confidence. Opening browser to authenticate... (Ctrl+C to cancel)',
    );
    hint(`Authenticated as ${result.workspace ?? 'unknown'} (${result.region})`);
    return result.accessToken;
  } catch (err) {
    fail(`Login failed: ${(err as Error).message}`);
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
