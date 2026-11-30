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
import { markFailed, hint } from '@output/index.js';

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
  markFailed(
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

/** Opens the browser OAuth flow; `say` prints the prompt and fallback URL. */
export async function browserLogin(opts: {
  profile?: string;
  prompt: string;
  say?: (text: string) => void;
}): Promise<AuthResult> {
  const say = opts.say ?? hint;
  say(opts.prompt);
  const result = await authenticate({
    mode: 'login',
    profile: opts.profile,
    onUrl: (url) => say(`If the browser did not open, visit:\n${url}`),
  });
  say(`Authenticated as ${result.workspace ?? 'unknown'} (${result.region})`);
  return result;
}

function loginPrompt(expired: boolean): string {
  return expired
    ? 'Session expired. Opening browser to re-authenticate... (Ctrl+C to cancel)'
    : 'Not logged in to Confidence. Opening browser to authenticate... (Ctrl+C to cancel)';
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
    if (opts?.forceLogin) {
      const result = await browserLogin({
        profile,
        prompt: 'Opening browser to authenticate... (Ctrl+C to cancel)',
      });
      return result.accessToken;
    }

    const loaded = await tryLoadAuthToken(profile);
    if (loaded.token) return loaded.token;
    if (!isInteractive() && !opts?.loginWhenNonInteractive) {
      return failNotAuthenticated(loaded.expired);
    }

    const result = await browserLogin({ profile, prompt: loginPrompt(loaded.expired) });
    return result.accessToken;
  } catch (err) {
    markFailed(`Login failed: ${(err as Error).message}`);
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
