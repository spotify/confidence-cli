import {
  AUTH_AUDIENCE,
  AUTH_DEVICE_CODE_PATH,
  AUTH_TOKEN_PATH,
} from '@spotify-confidence/shared-kernel';
import type { PendingDevice } from '../credentials/pending.js';
import { expiredDeviceLogin } from '../errors.js';
import { CLI_CLIENT_ID, LOGIN_SCOPE } from './constants.js';
import { oauthFailure, postAuthForm, readOAuthBody, type TokenResponse } from './exchange.js';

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

function seconds(value: number | string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : fallback;
}

export async function requestDeviceGrant(signal?: AbortSignal): Promise<{
  prompt: DeviceAuthorization;
  pending: PendingDevice;
}> {
  const res = await postAuthForm(
    AUTH_DEVICE_CODE_PATH,
    { client_id: CLI_CLIENT_ID, scope: LOGIN_SCOPE, audience: AUTH_AUDIENCE },
    signal,
  ).catch((err: unknown) => {
    if (!isUnreachable(err, signal)) throw err;
    throw new Error('Could not reach Confidence. Check your network connection.', { cause: err });
  });
  if (!res.ok) {
    throw oauthFailure('Could not start device sign-in', res, await readOAuthBody(res));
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
    signal,
  ).catch((err: unknown) => {
    if (isUnreachable(err, signal)) return null;
    throw err;
  });
  if (!res) return 'unavailable';
  const body = await readOAuthBody<TokenResponse>(res);
  if (!res.ok || body.error) {
    if (body.error === 'authorization_pending') return 'pending';
    if (body.error === 'slow_down' || res.status === 429) return 'slow_down';
    if (res.status >= 500) return 'unavailable';
    if (body.error === 'access_denied') {
      throw new Error(body.error_description || 'Sign-in was denied in the browser.');
    }
    if (body.error === 'expired_token') throw expiredDeviceLogin();
    throw oauthFailure('Device sign-in failed', res, body);
  }
  if (!body.access_token) {
    throw new Error('Device token response did not include an access token.');
  }
  return { access_token: body.access_token, refresh_token: body.refresh_token };
}

function isUnreachable(err: unknown, signal?: AbortSignal): boolean {
  const timedOut = err instanceof DOMException && err.name === 'TimeoutError';
  return isNetworkFailure(err) || (timedOut && !signal?.aborted);
}

/** A refused redirect is also a `fetch failed` TypeError, so its cause tells them apart. */
function isNetworkFailure(err: unknown): boolean {
  if (!(err instanceof TypeError) || !/^(fetch failed|failed to fetch)$/i.test(err.message))
    return false;
  const cause = (err as { cause?: { message?: string } }).cause;
  return !/redirect/i.test(cause?.message ?? '');
}
