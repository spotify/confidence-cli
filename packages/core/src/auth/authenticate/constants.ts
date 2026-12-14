import { AUTH_HOST, ENV_VARS } from '@spotify-confidence/shared-kernel';
import { env } from '../../system/env.js';

export function authBaseUrl(): string {
  return env(ENV_VARS.authUrl, `https://${env(ENV_VARS.authDomain, AUTH_HOST)}`);
}
export const AUTH_SCOPE = 'openid profile email offline_access';
export const AUTH_CLIENT_ID_SIGNUP = '82qMvwZvqd3t3S0gRDvs8R53TehQXSJY';
/**
 * The web app's client, which the CLI has logged in with so far. Credentials saved without a
 * `clientId` came from it, so their refresh tokens must still be refreshed with it.
 */
export const WEB_APP_CLIENT_ID = '2fG3H4RhlAbIZm9Rfn32zTaILH7w1X4w';
/** The client new logins use. Becomes the dedicated native CLI client once Auth0 has it. */
export const AUTH_CLIENT_ID_LOGIN = WEB_APP_CLIENT_ID;

/** `CONFIDENCE_AUTH_CLIENT_ID` overrides the login client, to try a new one before it ships. */
export function loginClientId(): string {
  return env(ENV_VARS.authClientId, AUTH_CLIENT_ID_LOGIN);
}
/** Long enough to copy the callback address between machines by hand. */
export const AUTH_TIMEOUT_MS = 600_000;

export const SESSION_EXPIRED_ERR = 'session_expired';
export const MALFORMED_TOKEN_ERR = 'malformed_token';
