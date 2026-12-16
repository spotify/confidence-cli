import { existsSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  AUTH_AUDIENCE,
  AUTH_DEVICE_CODE_PATH,
  AUTH_TOKEN_PATH,
  JWT_CLAIMS,
  SIGNUP_URL,
} from '@spotify-confidence/shared-kernel';
import { ensureDir } from '../../system/config-dir.js';
import { canOpenBrowser, openBrowser } from '../../system/browser.js';
import { tryReadJsonFile } from '../../system/json-file.js';
import { decodeJwtPayload } from '../jwt.js';
import { pendingPath } from '../credentials/paths.js';
import { AuthCancelledError } from '../errors.js';
import { authBaseUrl, CLI_CLIENT_ID, LOGIN_SCOPE } from './constants.js';
import type { TokenResponse } from './exchange.js';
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
  interval: number;
};

type PendingDevice = {
  deviceCode: string;
  interval: number;
  expiresAt: number;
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

function postForm(path: string, params: Record<string, string>, signal?: AbortSignal) {
  return fetch(`${authBaseUrl()}${path}`, {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
    signal,
  });
}

export type DevicePollOutcome =
  { status: 'approved'; result: AuthResult } | { status: 'pending' } | { status: 'slow_down' };

function seconds(value: number | string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : fallback;
}

function clearPending(profile?: string): void {
  const path = pendingPath(profile);
  if (existsSync(path)) unlinkSync(path);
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

/**
 * Starts an Auth0 device-code sign-in and saves the device code locally. The user picks the
 * workspace in the browser.
 */
export async function beginDeviceLogin(
  opts: { profile?: string; signal?: AbortSignal } = {},
): Promise<DeviceAuthorization> {
  const path = pendingPath(opts.profile);
  const res = await postForm(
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
  ensureDir(dirname(path));
  const pending: PendingDevice = {
    deviceCode,
    interval,
    expiresAt: Date.now() + expiresIn * 1000,
  };
  writeFileSync(path, JSON.stringify(pending), {
    encoding: 'utf-8',
    mode: 0o600,
  });

  return { deviceCode, userCode, verificationUri, verificationUriComplete, expiresIn, interval };
}

/** Polls the device token endpoint once; persists credentials if approved. */
export async function pollDeviceLoginOnce(
  opts: { profile?: string; deviceCode?: string; signal?: AbortSignal } = {},
): Promise<DevicePollOutcome> {
  const pending = tryReadJsonFile<PendingDevice>(pendingPath(opts.profile));
  if (opts.deviceCode && pending?.deviceCode !== opts.deviceCode) {
    throw new Error('Device sign-in was cancelled or replaced.');
  }
  const deviceCode = pending?.deviceCode;
  if (!deviceCode || Date.now() >= pending.expiresAt) {
    clearPending(opts.profile);
    throw new Error(
      'No device sign-in is waiting, or the code has expired. Run `confidence login` again.',
    );
  }

  const res = await postForm(
    AUTH_TOKEN_PATH,
    { grant_type: DEVICE_CODE_GRANT, device_code: deviceCode, client_id: CLI_CLIENT_ID },
    opts.signal,
  );

  const body = (await res.json().catch(() => ({}))) as RawTokenResponse;

  opts.signal?.throwIfAborted();
  if (tryReadJsonFile<PendingDevice>(pendingPath(opts.profile))?.deviceCode !== deviceCode) {
    throw new Error('Device sign-in was cancelled or replaced.');
  }
  if (!res.ok || body.error) {
    if (body.error === 'authorization_pending') return { status: 'pending' };
    if (body.error === 'slow_down' || res.status === 429) return { status: 'slow_down' };
    if (res.status >= 500) {
      throw new Error('Sign-in temporarily unavailable. Retry with `confidence login --finish`.');
    }
    clearPending(opts.profile);
    if (body.error === 'access_denied') {
      throw new Error(body.error_description || 'Sign-in was denied in the browser.');
    }
    if (body.error === 'expired_token') {
      throw new Error('Device code expired. Run `confidence login` again.');
    }
    throw new Error(
      `Device sign-in failed (${res.status}): ${body.error_description ?? body.error ?? res.statusText}`,
    );
  }

  if (!body.access_token) {
    throw new Error('Device token response did not include an access token.');
  }

  const tokens = body as TokenResponse;
  clearPending(opts.profile);
  // "Continue with personal account" in Auth0's organization picker signs in without a workspace,
  // and the API rejects tokens without one.
  if (!decodeJwtPayload(tokens.access_token)[JWT_CLAIMS.accountName]) {
    throw new Error(
      `Pick a workspace in the browser to sign in to Confidence. Not in a workspace yet? Create one at ${SIGNUP_URL}`,
    );
  }
  persistTokens(tokens, CLI_CLIENT_ID, opts.profile);
  return { status: 'approved', result: toAuthResult(tokens) };
}

/** Finishes a pending device sign-in by polling until approved (or checking once when `wait: false`). */
export async function finishDeviceLogin(
  opts: {
    profile?: string;
    wait?: boolean;
    intervalMs?: number;
    signal?: AbortSignal;
  } = {},
): Promise<AuthResult> {
  const pending = tryReadJsonFile<PendingDevice>(pendingPath(opts.profile));
  if (!pending?.deviceCode || Date.now() > pending.expiresAt) {
    clearPending(opts.profile);
    throw new Error(
      'No device sign-in is waiting, or the code has expired. Run `confidence login` again.',
    );
  }

  let intervalMs = opts.intervalMs ?? pending.interval * 1000;
  for (;;) {
    const outcome = await pollDeviceLoginOnce({
      profile: opts.profile,
      deviceCode: pending.deviceCode,
      signal: opts.signal,
    });
    if (outcome.status === 'approved') return outcome.result;
    if (opts.wait === false) {
      throw new Error(
        'Still waiting for approval in the browser. Complete sign-in at the link and run `confidence login --finish` again.',
      );
    }
    if (outcome.status === 'slow_down') intervalMs += 5000;
    await waitMs(Math.min(intervalMs, pending.expiresAt - Date.now()), opts.signal);
  }
}

/** Starts a device sign-in, displays the prompt via `onPrompt`, opens the browser when local, and polls until approved. */
export async function authenticateWithDevice(
  opts: {
    profile?: string;
    openBrowser?: boolean;
    onPrompt?: (auth: DeviceAuthorization) => void;
    intervalMs?: number;
    signal?: AbortSignal;
  } = {},
): Promise<AuthResult> {
  const auth = await beginDeviceLogin({
    profile: opts.profile,
    signal: opts.signal,
  });
  try {
    opts.onPrompt?.(auth);
    opts.signal?.throwIfAborted();
    if (opts.openBrowser ?? canOpenBrowser()) openBrowser(auth.verificationUriComplete);
    return await finishDeviceLogin(opts);
  } catch (err) {
    if (!opts.signal?.aborted) throw err;
    if (tryReadJsonFile<PendingDevice>(pendingPath(opts.profile))?.deviceCode === auth.deviceCode) {
      clearPending(opts.profile);
    }
    throw new AuthCancelledError();
  }
}
