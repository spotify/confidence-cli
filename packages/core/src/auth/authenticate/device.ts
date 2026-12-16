import {
  AUTH_AUDIENCE,
  AUTH_DEVICE_CODE_PATH,
  AUTH_TOKEN_PATH,
  SIGNUP_URL,
} from '@spotify-confidence/shared-kernel';
import { canOpenBrowser, openBrowser } from '../../system/browser.js';
import { extractAccountName } from '../jwt.js';
import {
  clearPendingDevice,
  readPendingDevice,
  writePendingDevice,
  type PendingDevice,
} from '../credentials/pending.js';
import { AuthCancelledError, DeviceLoginError } from '../errors.js';
import { CLI_CLIENT_ID, LOGIN_SCOPE } from './constants.js';
import { postAuthForm, type TokenResponse } from './exchange.js';
import { persistTokens, toAuthResult, type AuthResult } from './tokens.js';

const DEFAULT_INTERVAL_SECONDS = 5;
const DEFAULT_EXPIRES_IN_SECONDS = 900;
const DEVICE_CODE_GRANT = 'urn:ietf:params:oauth:grant-type:device_code';

export type DeviceAuthorization = {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  verificationUriComplete: string;
  expiresIn: number;
};

type RawAuthorizeResponse = {
  device_code?: string;
  user_code?: string;
  verification_uri?: string;
  verification_uri_complete?: string;
  expires_in?: number | string;
  interval?: number | string;
};

type RawTokenResponse = Partial<TokenResponse> & {
  error?: string;
  error_description?: string;
};

type PollOutcome = { status: 'approved'; result: AuthResult } | { status: 'pending' | 'slow_down' };

function seconds(value: number | string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : fallback;
}

function expired(): DeviceLoginError {
  return new DeviceLoginError('No device sign-in is waiting, or the code has expired.', 'restart');
}

function readPending(profile?: string): PendingDevice {
  const pending = readPendingDevice(profile);
  if (pending?.deviceCode && Date.now() < pending.expiresAt) return pending;
  clearPendingDevice(profile);
  throw expired();
}

/** A newer sign-in, logout or cancel replaces or removes the pending code. */
function isCurrent(profile: string | undefined, deviceCode: string): boolean {
  return readPendingDevice(profile)?.deviceCode === deviceCode;
}

function waitMs(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new AuthCancelledError());
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    function onAbort(): void {
      clearTimeout(timer);
      reject(new AuthCancelledError());
    }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function beginDeviceLogin(
  opts: { profile?: string; signal?: AbortSignal } = {},
): Promise<DeviceAuthorization> {
  const res = await postAuthForm(
    AUTH_DEVICE_CODE_PATH,
    { client_id: CLI_CLIENT_ID, scope: LOGIN_SCOPE, audience: AUTH_AUDIENCE },
    opts.signal,
  );

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as RawTokenResponse;
    throw new Error(
      `Could not start device sign-in (${res.status}): ${body.error_description ?? body.error ?? res.statusText}`,
    );
  }

  const raw = (await res.json()) as RawAuthorizeResponse;
  const deviceCode = raw.device_code;
  const userCode = raw.user_code;
  const verificationUri = raw.verification_uri;
  if (!deviceCode || !userCode || !verificationUri) {
    throw new Error('Device authorization response was missing required fields.');
  }

  const verificationUriComplete =
    raw.verification_uri_complete ?? `${verificationUri}?user_code=${encodeURIComponent(userCode)}`;
  const expiresIn = seconds(raw.expires_in, DEFAULT_EXPIRES_IN_SECONDS);
  const interval = seconds(raw.interval, DEFAULT_INTERVAL_SECONDS);

  opts.signal?.throwIfAborted();
  writePendingDevice(
    { deviceCode, interval, expiresAt: Date.now() + expiresIn * 1000 },
    opts.profile,
  );

  return { deviceCode, userCode, verificationUri, verificationUriComplete, expiresIn };
}

/**
 * `session`: a sign-in to a workspace, saved as the profile's credentials. `identity`: a sign-in
 * before the user has a workspace (signup); the token proves who they are and is not saved.
 */
type Purpose = 'session' | 'identity';

async function pollOnce(
  pending: PendingDevice,
  purpose: Purpose,
  opts: { profile?: string; signal?: AbortSignal },
): Promise<PollOutcome> {
  const res = await postAuthForm(
    AUTH_TOKEN_PATH,
    { grant_type: DEVICE_CODE_GRANT, device_code: pending.deviceCode, client_id: CLI_CLIENT_ID },
    opts.signal,
  );
  const body = (await res.json().catch(() => ({}))) as RawTokenResponse;

  opts.signal?.throwIfAborted();
  if (!isCurrent(opts.profile, pending.deviceCode)) {
    throw new Error('Device sign-in was cancelled or replaced.');
  }
  if (!res.ok || body.error) {
    if (body.error === 'authorization_pending') return { status: 'pending' };
    if (body.error === 'slow_down' || res.status === 429) return { status: 'slow_down' };
    if (res.status >= 500) {
      throw new DeviceLoginError('Sign-in temporarily unavailable.', 'finish');
    }
    clearPendingDevice(opts.profile);
    if (body.error === 'access_denied') {
      throw new Error(body.error_description || 'Sign-in was denied in the browser.');
    }
    if (body.error === 'expired_token') {
      throw expired();
    }
    throw new Error(
      `Device sign-in failed (${res.status}): ${body.error_description ?? body.error ?? res.statusText}`,
    );
  }

  clearPendingDevice(opts.profile);
  if (!body.access_token) {
    throw new Error('Device token response did not include an access token.');
  }
  const tokens = body as TokenResponse;
  if (purpose === 'identity') return { status: 'approved', result: toAuthResult(tokens) };
  // "Continue with personal account" in Auth0's organization picker signs in without a workspace.
  if (!extractAccountName(tokens.access_token)) {
    throw new Error(
      `Pick a workspace in the browser to sign in to Confidence. Not in a workspace yet? Create one at ${SIGNUP_URL}`,
    );
  }
  persistTokens(tokens, CLI_CLIENT_ID, opts.profile);
  return { status: 'approved', result: toAuthResult(tokens) };
}

type WaitOptions = {
  profile?: string;
  wait?: boolean;
  intervalMs?: number;
  signal?: AbortSignal;
};

async function waitForApproval(purpose: Purpose, opts: WaitOptions): Promise<AuthResult> {
  const pending = readPending(opts.profile);

  let intervalMs = opts.intervalMs ?? pending.interval * 1000;
  for (;;) {
    const outcome = await pollOnce(pending, purpose, opts);
    if (outcome.status === 'approved') return outcome.result;
    if (opts.wait === false) {
      throw new DeviceLoginError('Still waiting for approval in the browser.', 'finish');
    }
    if (outcome.status === 'slow_down') intervalMs += 5000;
    if (Date.now() >= pending.expiresAt) {
      clearPendingDevice(opts.profile);
      throw expired();
    }
    await waitMs(Math.min(intervalMs, pending.expiresAt - Date.now()), opts.signal);
  }
}

export function finishDeviceLogin(opts: WaitOptions = {}): Promise<AuthResult> {
  return waitForApproval('session', opts);
}

type DeviceSignInOptions = {
  profile?: string;
  openBrowser?: boolean;
  onPrompt?: (auth: DeviceAuthorization) => void;
  intervalMs?: number;
  signal?: AbortSignal;
};

async function signInWithDevice(purpose: Purpose, opts: DeviceSignInOptions): Promise<AuthResult> {
  const auth = await beginDeviceLogin(opts);
  try {
    opts.onPrompt?.(auth);
    opts.signal?.throwIfAborted();
    if (opts.openBrowser ?? canOpenBrowser()) openBrowser(auth.verificationUriComplete);
    return await waitForApproval(purpose, opts);
  } catch (err) {
    if (!opts.signal?.aborted) throw err;
    if (isCurrent(opts.profile, auth.deviceCode)) clearPendingDevice(opts.profile);
    throw new AuthCancelledError();
  }
}

/** Signs in to a workspace the user picks in the browser and saves the session. */
export function authenticateWithDevice(opts: DeviceSignInOptions = {}): Promise<AuthResult> {
  return signInWithDevice('session', opts);
}

/** Signs in without a workspace, for creating one; the token is returned, not saved. */
export function identifyWithDevice(opts: DeviceSignInOptions = {}): Promise<AuthResult> {
  return signInWithDevice('identity', opts);
}
