import { createInterface } from 'node:readline';
import {
  envClientCredentials,
  exchangeClientCredentials,
  loadValidToken,
  PASTE_CALLBACK_HINT,
  refreshAccessToken,
  hasExpiredSession,
  hasMalformedToken,
  startAuthentication,
  isInteractive,
  type AuthOptions,
  type AuthResult,
  type StoredToken,
} from '@spotify-confidence/core';
import { noop } from '@spotify-confidence/shared-kernel';
import { markFailed, hint } from '@output/index.js';

/** Loads the stored token, refreshing it when it has expired. */
async function tryLoadAuthToken(profile?: string): Promise<StoredToken> {
  const stored = loadValidToken(profile);
  if (stored.token) return stored;

  if (!stored.expired) {
    const envClient = envClientCredentials();
    if (!envClient) return stored;
    const result = await exchangeClientCredentials(envClient);
    return { token: result.accessToken, expired: false };
  }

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

const CANCEL_HINT = '(Ctrl+C to cancel)';
export const LOGIN_PROMPT = `Signing in to Confidence... ${CANCEL_HINT}`;

/** Loads a stored token without ever opening a browser; fails when none is usable. */
export async function requireAuth(profile?: string): Promise<string | null> {
  const { token, expired } = await tryLoadAuthToken(profile);
  return token ?? failNotAuthenticated(expired);
}

/**
 * Runs the OAuth flow in the terminal: prints the sign-in URL, and with `paste`
 * (default: stdin is a terminal) also takes the pasted callback address from stdin.
 */
export async function terminalAuth(
  opts: AuthOptions & { say: (text: string) => void; paste?: boolean },
): Promise<AuthResult> {
  const { say, paste = Boolean(process.stdin.isTTY), ...authOptions } = opts;
  const session = startAuthentication({
    ...authOptions,
    onUrl: (url) => {
      say(`Sign in at:\n${url}`);
      if (paste) say(PASTE_CALLBACK_HINT);
    },
  });
  if (paste) {
    const lines = createInterface({ input: process.stdin, terminal: false });
    lines.on('line', async (line) => {
      if (!line.trim()) return;
      const pasted = await session.paste(line);
      if (!pasted.accepted) say(pasted.reason);
    });
    void session.result.finally(() => lines.close()).catch(noop);
  }
  return session.result;
}

/** Logs in; `browser: false` never opens one, `browser: true` always does. */
export async function browserLogin(opts: {
  profile?: string;
  prompt: string;
  say?: (text: string) => void;
  browser?: boolean;
  paste?: boolean;
}): Promise<AuthResult> {
  const say = opts.say ?? hint;
  say(opts.prompt);
  const result = await terminalAuth({
    mode: 'login',
    profile: opts.profile,
    openBrowser: opts.browser,
    paste: opts.paste,
    say,
  });
  say(`Authenticated as ${result.workspace ?? 'unknown'} (${result.region})`);
  return result;
}

function loginPrompt(expired: boolean): string {
  return expired
    ? `Session expired. Signing in again... ${CANCEL_HINT}`
    : `Not logged in to Confidence. ${LOGIN_PROMPT}`;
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
        prompt: LOGIN_PROMPT,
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
