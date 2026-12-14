import { existsSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DEVICE_AUTHORIZE_PATH,
  DEVICE_REFRESH_PATH,
  DEVICE_REVOKE_PATH,
  DEVICE_TOKEN_PATH,
  ENV_VARS,
  ONBOARDING_BASE_URL,
  type ApiClientCredentials,
} from '@spotify-confidence/shared-kernel';
import { ensureDir } from '../../system/config-dir.js';
import { canOpenBrowser, openBrowser } from '../../system/browser.js';
import { env } from '../../system/env.js';
import { tryReadJsonFile } from '../../system/json-file.js';
import { credentialsDir } from '../credentials/paths.js';
import { writeCredentials } from '../credentials/store.js';
import { AuthCancelledError } from '../errors.js';
import { extractOrganization, extractRegion, extractWorkspace } from '../jwt.js';
import { SESSION_EXPIRED_ERR } from './constants.js';
import type { AuthResult } from './tokens.js';

const PENDING_DEVICE_FILE = 'pending-device.json';
const DEFAULT_INTERVAL_SECONDS = 5;
const DEFAULT_EXPIRES_IN_SECONDS = 1800;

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
  deviceCode?: string;
  device_code?: string;
  userCode?: string;
  user_code?: string;
  verificationUri?: string;
  verification_uri?: string;
  verificationUriComplete?: string;
  verification_uri_complete?: string;
  expiresIn?: number;
  expires_in?: number;
  interval?: number;
};

type RawTokenResponse = {
  accessToken?: string;
  access_token?: string;
  refreshToken?: string;
  refresh_token?: string;
  apiClient?: ApiClientCredentials;
  error?: string;
  error_description?: string;
  message?: string;
};

export type DevicePollOutcome =
  { status: 'approved'; result: AuthResult } | { status: 'pending' } | { status: 'slow_down' };

function onboardingUrl(path: string): string {
  return `${env(ENV_VARS.onboardingUrl, ONBOARDING_BASE_URL)}${path}`;
}

function pendingPath(profile?: string): string {
  return join(credentialsDir(profile), PENDING_DEVICE_FILE);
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

/** Starts a Confidence device-code sign-in/sign-up session and saves the device code locally. */
export async function beginDeviceLogin(
  opts: { profile?: string; signal?: AbortSignal } = {},
): Promise<DeviceAuthorization> {
  const res = await fetch(onboardingUrl(DEVICE_AUTHORIZE_PATH), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientName: 'Confidence CLI' }),
    signal: opts.signal,
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as RawTokenResponse;
    throw new Error(
      `Could not start device sign-in (${res.status}): ${body.message ?? res.statusText}`,
    );
  }

  const raw = (await res.json()) as RawAuthorizeResponse;
  const deviceCode = raw.deviceCode ?? raw.device_code;
  const userCode = raw.userCode ?? raw.user_code;
  const verificationUri = raw.verificationUri ?? raw.verification_uri;
  if (!deviceCode || !userCode || !verificationUri) {
    throw new Error('Device authorization response was missing required fields.');
  }

  const verificationUriComplete =
    raw.verificationUriComplete ??
    raw.verification_uri_complete ??
    `${verificationUri}?code=${encodeURIComponent(userCode)}`;
  const expiresIn = raw.expiresIn ?? raw.expires_in ?? DEFAULT_EXPIRES_IN_SECONDS;
  const interval = raw.interval ?? DEFAULT_INTERVAL_SECONDS;

  ensureDir(credentialsDir(opts.profile));
  const pending: PendingDevice = {
    deviceCode,
    interval,
    expiresAt: Date.now() + expiresIn * 1000,
  };
  writeFileSync(pendingPath(opts.profile), JSON.stringify(pending), {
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
  const deviceCode = opts.deviceCode ?? pending?.deviceCode;
  if (!deviceCode || (pending && Date.now() > pending.expiresAt)) {
    clearPending(opts.profile);
    throw new Error(
      'No device sign-in is waiting, or the code has expired. Run `confidence login` again.',
    );
  }

  const res = await fetch(onboardingUrl(DEVICE_TOKEN_PATH), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deviceCode }),
    signal: opts.signal,
  });

  const body = (await res.json().catch(() => ({}))) as RawTokenResponse;

  if (!res.ok || body.error) {
    if (body.error === 'authorization_pending') return { status: 'pending' };
    if (body.error === 'slow_down') return { status: 'slow_down' };
    clearPending(opts.profile);
    if (body.error === 'access_denied') {
      throw new Error('Sign-in was denied in the browser.');
    }
    if (body.error === 'expired_token') {
      throw new Error('Device code expired. Run `confidence login` again.');
    }
    throw new Error(
      `Device sign-in failed (${res.status}): ${body.error_description ?? body.message ?? body.error ?? res.statusText}`,
    );
  }

  const accessToken = body.accessToken ?? body.access_token;
  if (!accessToken) {
    throw new Error('Device token response did not include an access token.');
  }

  const refreshToken = body.refreshToken ?? body.refresh_token;
  clearPending(opts.profile);
  writeCredentials(
    {
      accessToken,
      ...(refreshToken ? { refreshToken, authSource: 'device' as const } : {}),
      ...(body.apiClient ? { apiClient: body.apiClient } : {}),
      organization: extractOrganization(accessToken),
    },
    opts.profile,
  );

  return {
    status: 'approved',
    result: {
      accessToken,
      refreshToken,
      region: extractRegion(accessToken),
      workspace: extractWorkspace(accessToken),
    },
  };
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
    if (Date.now() + intervalMs > pending.expiresAt) {
      clearPending(opts.profile);
      throw new Error('Device code expired. Run `confidence login` again.');
    }
    await waitMs(intervalMs, opts.signal);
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
  const auth = await beginDeviceLogin({ profile: opts.profile, signal: opts.signal });
  opts.onPrompt?.(auth);
  if (opts.openBrowser ?? canOpenBrowser()) {
    openBrowser(auth.verificationUriComplete);
  }
  return finishDeviceLogin({
    profile: opts.profile,
    wait: true,
    intervalMs: opts.intervalMs,
    signal: opts.signal,
  });
}

/** Rotates a 30-day device refresh token for a fresh 24-hour Confidence JWT. */
export async function refreshDeviceToken(
  refreshToken: string,
  profile?: string,
): Promise<AuthResult> {
  const res = await fetch(onboardingUrl(DEVICE_REFRESH_PATH), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });

  const body = (await res.json().catch(() => ({}))) as RawTokenResponse;
  if (!res.ok) {
    const isRejected = res.status === 400 || res.status === 401 || res.status === 403;
    throw new Error(
      `Device token refresh failed (${res.status}): ${body.message ?? res.statusText}`,
      isRejected ? { cause: SESSION_EXPIRED_ERR } : undefined,
    );
  }

  const accessToken = body.accessToken ?? body.access_token;
  const nextRefresh = body.refreshToken ?? body.refresh_token;
  if (!accessToken || !nextRefresh) {
    throw new Error('Device token refresh response was missing required tokens.');
  }

  writeCredentials(
    {
      accessToken,
      refreshToken: nextRefresh,
      authSource: 'device',
      organization: extractOrganization(accessToken),
    },
    profile,
  );

  return {
    accessToken,
    refreshToken: nextRefresh,
    region: extractRegion(accessToken),
    workspace: extractWorkspace(accessToken),
  };
}

/** Best-effort revocation of a device refresh token on logout. */
export async function revokeDeviceToken(refreshToken: string): Promise<void> {
  try {
    await fetch(onboardingUrl(DEVICE_REVOKE_PATH), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    // Logout always clears local credentials even when offline.
  }
}
