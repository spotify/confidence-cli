import { AUTH_HOST, ENV_VARS } from '@spotify-confidence/shared-kernel';
import { env } from '../../system/env.js';

export function authBaseUrl(): string {
  return env(ENV_VARS.authUrl, `https://${env(ENV_VARS.authDomain, AUTH_HOST)}`);
}
export const AUTH_SCOPE = 'openid profile email offline_access';
export const AUTH_CLIENT_ID_SIGNUP = '82qMvwZvqd3t3S0gRDvs8R53TehQXSJY';
export const AUTH_CLIENT_ID_LOGIN = '2fG3H4RhlAbIZm9Rfn32zTaILH7w1X4w';
export const AUTH_TIMEOUT_MS = 120_000;
/** Copying an address between machines takes longer than a browser redirect. */
export const AUTH_PASTE_TIMEOUT_MS = 600_000;

export const SESSION_EXPIRED_ERR = 'session_expired';
export const MALFORMED_TOKEN_ERR = 'malformed_token';
