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
 * Auth0's device flow has no Organizations support, so the workspace is requested as a
 * `workspace:<name>` scope that the tenant's "Add workspace to device token" Action reads.
 * No `offline_access`: a device sign-in lasts as long as its access token (24 hours).
 */
export function loginScope(workspace?: string): string {
  const scopes = ['openid', 'profile', 'email'];
  if (workspace) scopes.push(`workspace:${workspace}`);
  return scopes.join(' ');
}
