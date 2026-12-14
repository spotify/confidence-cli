import { existsSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ensureDir } from '../../system/config-dir.js';
import { tryReadJsonFile } from '../../system/json-file.js';
import { credentialsDir } from '../credentials/paths.js';
import { AUTH_TIMEOUT_MS, loginClientId } from './constants.js';
import { CODE_NOT_ACCEPTED, NOT_A_CALLBACK, REDIRECT_URI, parseAuthCallback } from './callback.js';
import { buildAuthUrl, exchangeCode } from './exchange.js';
import { generatePKCE } from './pkce.js';
import { persistTokens, resolveOrganization, toAuthResult, type AuthResult } from './tokens.js';

/**
 * A login split over two commands, for agents and remote shells where no process can stay
 * running between showing the URL and receiving the callback (dropped SSH, one-shot tools).
 * The PKCE verifier waits on disk, readable only by this user, until the code arrives.
 */
/** The client is kept too, so both steps use the same one even if the default changes between them. */
type PendingLogin = { verifier: string; clientId: string; createdAt: number };

const PENDING_FILE = 'pending-login.json';

const NO_PENDING_LOGIN = `No sign-in is waiting, or it is older than ${AUTH_TIMEOUT_MS / 60_000} minutes.`;

function pendingPath(profile?: string): string {
  return join(credentialsDir(profile), PENDING_FILE);
}

function clearPending(profile?: string): void {
  const path = pendingPath(profile);
  if (existsSync(path)) unlinkSync(path);
}

/** Starts a login and returns the URL to sign in at. Replaces any login still waiting. */
export function beginLogin(opts: { profile?: string } = {}): string {
  const { verifier, challenge } = generatePKCE();
  const clientId = loginClientId();
  ensureDir(credentialsDir(opts.profile));
  const path = pendingPath(opts.profile);
  const pending: PendingLogin = { verifier, clientId, createdAt: Date.now() };
  writeFileSync(path, JSON.stringify(pending), { encoding: 'utf-8', mode: 0o600 });
  return buildAuthUrl({
    clientId,
    challenge,
    redirectUri: REDIRECT_URI,
    organization: resolveOrganization(opts.profile),
  });
}

/**
 * Finishes the login `beginLogin` started, from the pasted callback address or code, and
 * persists the tokens. A refused code leaves the login waiting, so the user can paste again.
 */
export async function finishLogin(opts: { input: string; profile?: string }): Promise<AuthResult> {
  const pending = tryReadJsonFile<PendingLogin>(pendingPath(opts.profile));
  if (!pending?.verifier || !pending.clientId || Date.now() - pending.createdAt > AUTH_TIMEOUT_MS) {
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
    throw new Error(`Sign-in failed: ${reason}`);
  }

  let data;
  try {
    data = await exchangeCode({
      code,
      clientId: pending.clientId,
      verifier: pending.verifier,
      redirectUri: REDIRECT_URI,
    });
  } catch (err) {
    throw new Error(CODE_NOT_ACCEPTED, { cause: err });
  }
  clearPending(opts.profile);
  persistTokens(data, pending.clientId, opts.profile);
  return toAuthResult(data);
}
