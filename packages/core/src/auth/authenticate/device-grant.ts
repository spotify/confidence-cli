import {
  AUTH_AUDIENCE,
  AUTH_DEVICE_CODE_PATH,
  AUTH_TOKEN_PATH,
} from '@spotify-confidence/shared-kernel';
import type { PendingDevice } from '../credentials/pending.js';
import { DeviceLoginError } from '../errors.js';
import { CLI_CLIENT_ID, LOGIN_SCOPE } from './constants.js';
import { postAuthForm, type TokenResponse } from './exchange.js';

export type DeviceAuthorization = {
  userCode: string;
  verificationUri: string;
  verificationUriComplete: string;
  expiresIn: number;
};

type DeviceResponse = {
  device_code?: string;
  user_code?: string;
  verification_uri?: string;
  verification_uri_complete?: string;
  expires_in?: number | string;
  interval?: number | string;
};

type OAuthError = { error?: string; error_description?: string };

function oauthFailure(what: string, res: Response, body: OAuthError): Error {
  return new Error(
    `${what} (${res.status}): ${body.error_description ?? body.error ?? res.statusText}`,
  );
}

function seconds(value: number | string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : fallback;
}

const REQUEST_TIMEOUT_MS = 15000;

function withTimeout(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

export async function requestDeviceGrant(signal?: AbortSignal): Promise<{
  prompt: DeviceAuthorization;
  pending: PendingDevice;
}> {
  const res = await postAuthForm(
    AUTH_DEVICE_CODE_PATH,
    { client_id: CLI_CLIENT_ID, scope: LOGIN_SCOPE, audience: AUTH_AUDIENCE },
    withTimeout(signal),
  );
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as OAuthError;
    throw oauthFailure('Could not start device sign-in', res, body);
  }

  const raw = (await res.json()) as DeviceResponse;
  const { device_code: deviceCode, user_code: userCode, verification_uri: verificationUri } = raw;
  if (!deviceCode || !userCode || !verificationUri) {
    throw new Error('Device authorization response was missing required fields.');
  }
  const verificationUriComplete =
    raw.verification_uri_complete ?? `${verificationUri}?user_code=${encodeURIComponent(userCode)}`;
  const expiresIn = seconds(raw.expires_in, 900);
  signal?.throwIfAborted();
  return {
    prompt: { userCode, verificationUri, verificationUriComplete, expiresIn },
    pending: {
      deviceCode,
      interval: seconds(raw.interval, 5),
      expiresAt: Date.now() + expiresIn * 1000,
    },
  };
}

export function expired(): DeviceLoginError {
  return new DeviceLoginError('No device sign-in is waiting, or the code has expired.', 'restart');
}

export async function pollDeviceGrant(
  deviceCode: string,
  signal?: AbortSignal,
): Promise<TokenResponse | 'pending' | 'slow_down' | 'unavailable'> {
  const res = await postAuthForm(
    AUTH_TOKEN_PATH,
    {
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      device_code: deviceCode,
      client_id: CLI_CLIENT_ID,
    },
    withTimeout(signal),
  ).catch((err: unknown) => {
    if (isNetworkFailure(err) || (isTimeout(err) && !signal?.aborted)) return null;
    throw err;
  });
  if (!res) return 'unavailable';
  const body = (await res.json().catch(() => ({}))) as Partial<TokenResponse> & OAuthError;
  if (!res.ok || body.error) {
    if (body.error === 'authorization_pending') return 'pending';
    if (body.error === 'slow_down' || res.status === 429) return 'slow_down';
    if (res.status >= 500) return 'unavailable';
    if (body.error === 'access_denied') {
      throw new Error(body.error_description || 'Sign-in was denied in the browser.');
    }
    if (body.error === 'expired_token') throw expired();
    throw oauthFailure('Device sign-in failed', res, body);
  }
  if (!body.access_token) {
    throw new Error('Device token response did not include an access token.');
  }
  return { access_token: body.access_token, refresh_token: body.refresh_token };
}

function isTimeout(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'TimeoutError';
}

/** Auth0 couldn't be reached. A refused redirect is also a `fetch failed` TypeError, so its cause tells them apart. */
function isNetworkFailure(err: unknown): boolean {
  if (!(err instanceof TypeError) || !/^(fetch failed|failed to fetch)$/i.test(err.message))
    return false;
  const cause = (err as { cause?: { message?: string } }).cause;
  return !/redirect/i.test(cause?.message ?? '');
}
