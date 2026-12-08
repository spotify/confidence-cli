import { existsSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ensureDir } from '../../system/config-dir.js';
import { tryReadJsonFile } from '../../system/json-file.js';
import { credentialsPath } from '../credentials/paths.js';
import { AUTH_CLIENT_ID_LOGIN, AUTH_TIMEOUT_MS } from './constants.js';
import { CODE_NOT_ACCEPTED, NOT_A_CALLBACK, REDIRECT_URI, parseAuthCallback } from './callback.js';
import { buildAuthUrl, exchangeCode } from './exchange.js';
import { generatePKCE } from './pkce.js';
import { persistTokens, resolveOrganization, toAuthResult, type AuthResult } from './tokens.js';

/**
 * A login split over two commands, for agents and remote shells where no process can stay
 * running between showing the URL and receiving the callback (dropped SSH, one-shot tools).
 * The PKCE verifier waits on disk, readable only by this user, until the code arrives.
 */
type PendingLogin = { verifier: string; createdAt: number };

const PENDING_FILE = 'pending-login.json';

/** Shown when there is no unexpired login to finish. */
export const NO_PENDING_LOGIN =
  'No sign-in is waiting. Run `confidence login --no-wait` first, then sign in within 10 minutes.';

function pendingPath(profile?: string): string {
  return join(dirname(credentialsPath(profile)), PENDING_FILE);
}

function clearPending(profile?: string): void {
  const path = pendingPath(profile);
  if (existsSync(path)) unlinkSync(path);
}

/** Starts a login and returns the URL to sign in at. Replaces any login still waiting. */
export function beginLogin(opts: { profile?: string; organization?: string } = {}): string {
  const { verifier, challenge } = generatePKCE();
  const path = pendingPath(opts.profile);
  ensureDir(dirname(path));
  const pending: PendingLogin = { verifier, createdAt: Date.now() };
  writeFileSync(path, JSON.stringify(pending), { encoding: 'utf-8', mode: 0o600 });
  return buildAuthUrl({
    clientId: AUTH_CLIENT_ID_LOGIN,
    challenge,
    redirectUri: REDIRECT_URI,
    organization: opts.organization ?? resolveOrganization(opts.profile),
  });
}

/**
 * Finishes the login `beginLogin` started, from the pasted callback address or code, and
 * persists the tokens. A refused code leaves the login waiting, so the user can paste again.
 */
export async function finishLogin(opts: { input: string; profile?: string }): Promise<AuthResult> {
  const pending = tryReadJsonFile<PendingLogin>(pendingPath(opts.profile));
  if (!pending?.verifier || Date.now() - pending.createdAt > AUTH_TIMEOUT_MS) {
    clearPending(opts.profile);
    throw new Error(NO_PENDING_LOGIN);
  }

  const params = parseAuthCallback(opts.input);
  if (!params) throw new Error(NOT_A_CALLBACK);
  const code = params.get('code');
  if (!code) {
    // Usually a stale remembered workspace; a new login without it starts over cleanly.
    clearPending(opts.profile);
    const reason = params.get('error_description') ?? params.get('error') ?? 'unknown error';
    throw new Error(`Sign-in failed: ${reason}. Run \`confidence login --no-wait\` again.`);
  }

  let data;
  try {
    data = await exchangeCode({
      code,
      clientId: AUTH_CLIENT_ID_LOGIN,
      verifier: pending.verifier,
      redirectUri: REDIRECT_URI,
    });
  } catch (err) {
    throw new Error(CODE_NOT_ACCEPTED, { cause: err });
  }
  clearPending(opts.profile);
  persistTokens(data.access_token, data.refresh_token, opts.profile);
  return toAuthResult(data);
}
