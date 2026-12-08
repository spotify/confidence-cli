import { createInterface } from 'node:readline';
import {
  loadValidToken,
  parseAuthCallback,
  refreshAccessToken,
  hasExpiredSession,
  hasMalformedToken,
  authenticate,
  isInteractive,
  type AuthResult,
  type StoredToken,
} from '@spotify-confidence/core';
import { markFailed, hint } from '@output/index.js';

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

const PASTE_HINT =
  'If the browser shows a "can\'t connect" page for localhost:8084 (common over SSH or in a container), copy the full address from its address bar and paste it here.';

const NOT_A_CALLBACK =
  'That is not the sign-in callback. Paste the address that starts with localhost:8084/callback?code=';

/** Reads stdin line by line until one is a callback address or code. */
function pastedCallbackReader(say: (text: string) => void) {
  return async function readPastedCallback(signal: AbortSignal): Promise<URLSearchParams> {
    const rl = createInterface({ input: process.stdin, terminal: false });
    signal.addEventListener('abort', () => rl.close(), { once: true });
    try {
      for await (const line of rl) {
        const params = parseAuthCallback(line);
        if (params) return params;
        if (line.trim()) say(NOT_A_CALLBACK);
      }
    } finally {
      rl.close();
    }
    // stdin ended or the login finished another way: the callback server or timeout settles it.
    return new Promise<never>(() => {});
  };
}

/**
 * Runs the OAuth flow; `say` prints the prompt and the sign-in URL. The browser opens
 * unless `browser` is false or this machine can't open one that reaches localhost.
 * With `paste` (default: stdin is a terminal), the user can paste the callback address.
 */
export async function browserLogin(opts: {
  profile?: string;
  prompt: string;
  say?: (text: string) => void;
  browser?: boolean;
  paste?: boolean;
}): Promise<AuthResult> {
  const say = opts.say ?? hint;
  const paste = opts.paste ?? Boolean(process.stdin.isTTY);
  say(opts.prompt);
  const result = await authenticate({
    mode: 'login',
    profile: opts.profile,
    openBrowser: opts.browser === false ? false : undefined,
    readPastedCallback: paste ? pastedCallbackReader(say) : undefined,
    onUrl: (url) => {
      say(`Sign in at:\n${url}`);
      if (paste) say(PASTE_HINT);
    },
  });
  say(`Authenticated as ${result.workspace ?? 'unknown'} (${result.region})`);
  return result;
}

function loginPrompt(expired: boolean): string {
  return expired
    ? 'Session expired. Signing in again... (Ctrl+C to cancel)'
    : 'Not logged in to Confidence. Signing in... (Ctrl+C to cancel)';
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
        prompt: 'Signing in to Confidence... (Ctrl+C to cancel)',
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
