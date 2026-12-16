import {
  loadValidToken,
  refreshAccessToken,
  hasExpiredSession,
  hasMalformedToken,
  authenticateWithDevice,
  isInteractive,
  DeviceLoginError,
  type DeviceAuthorization,
  type StoredToken,
} from '@spotify-confidence/core';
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

export function loginCommand(profile: string | undefined, finish = false): string {
  return `confidence login${finish ? ' --finish' : ''}${profile ? ` --profile=${profile}` : ''}`;
}

export function loginFailure(err: unknown, profile: string | undefined): string {
  const text = `Login failed: ${(err as Error).message}`;
  if (!(err instanceof DeviceLoginError)) return text;
  return `${text} Run \`${loginCommand(profile, err.nextStep === 'finish')}\`.`;
}

export function printDevicePrompt(
  auth: DeviceAuthorization,
  say: (text: string) => void,
  nextStep = 'Sign in there and confirm the code. Waiting for approval...',
): void {
  say(`Open this link on your phone or browser:\n  ${auth.verificationUriComplete}`);
  say(`Code: ${auth.userCode}`);
  say(nextStep);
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
        return failNotAuthenticated(loaded.expired);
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
