import { AUTH_HOST, ENV_VARS } from '@spotify-confidence/shared-kernel';
import { env } from '../../system/env.js';

export function authBaseUrl(): string {
  return env(ENV_VARS.authUrl, `https://${env(ENV_VARS.authDomain, AUTH_HOST)}`);
}
/**
 * The web app's client, which the CLI has logged in with so far. Credentials saved without a
 * `clientId` came from it, so their refresh tokens must still be refreshed with it.
 */
export const WEB_APP_CLIENT_ID = '2fG3H4RhlAbIZm9Rfn32zTaILH7w1X4w';
export const SESSION_EXPIRED_ERR = 'session_expired';
export const MALFORMED_TOKEN_ERR = 'malformed_token';

/** The Confidence CLI's own Auth0 client, which signs in with the device flow. */
export const CLI_CLIENT_ID = '5byfkyEejMOxBBCXhFyJwuT95rwA03mG';

/**
 * The workspace is picked in Auth0's organization picker in the browser. No `offline_access`: a
 * device sign-in lasts as long as its access token (24 hours).
 */
export const LOGIN_SCOPE = 'openid profile email';
