import { setTimeout as sleep } from 'node:timers/promises';
import { SIGNUP_URL } from '@spotify-confidence/shared-kernel';
import { canOpenBrowser, openBrowser } from '../../system/browser.js';
import {
  clearPendingDevice,
  readPendingDevice,
  updatePendingDevice,
  writePendingDevice,
  type PendingDevice,
} from '../credentials/pending.js';
import { AuthCancelledError, DeviceLoginError, expiredDeviceLogin } from '../errors.js';
import { readClaims } from '../jwt.js';
import { CLI_CLIENT_ID } from './constants.js';
import { pollDeviceGrant, requestDeviceGrant, type DeviceAuthorization } from './device-grant.js';
import { authResultFromToken, saveSession, type AuthResult } from './tokens.js';

export type { DeviceAuthorization };

type LoginOptions = { profile?: string; signal?: AbortSignal };
/** The only workspace the sign-in may pick; another one is refused before anything is saved. */
type ExpectedWorkspace = { name: string; displayName: string };
export type PromptOptions = {
  openBrowser?: boolean;
  onPrompt?: (auth: DeviceAuthorization) => void;
  signal?: AbortSignal;
};

async function startLogin({ profile, signal }: LoginOptions) {
  const grant = await requestDeviceGrant(signal);
  writePendingDevice(grant.pending, profile);
  return grant;
}

export async function beginDeviceLogin(opts: LoginOptions = {}): Promise<DeviceAuthorization> {
  return (await startLogin(opts)).prompt;
}

function showPrompt(prompt: DeviceAuthorization, opts: PromptOptions): void {
  opts.onPrompt?.(prompt);
  if (!opts.signal?.aborted && (opts.openBrowser ?? canOpenBrowser())) {
    openBrowser(prompt.verificationUriComplete);
  }
}

/**
 * A `saved` sign-in keeps its pending code in the profile, so `login --finish` can resume it and a
 * newer sign-in or logout replaces it. Without one (signup's identity), it lives only in memory.
 */
type Saved = { profile?: string; wait?: boolean };

/** Approved tokens; a `finish` error means the code is still pending and can be finished later. */
async function waitForApproval(pending: PendingDevice, signal?: AbortSignal, session?: Saved) {
  function isCurrent() {
    return session !== undefined && isPendingCode(session.profile, pending);
  }

  function assertActive() {
    signal?.throwIfAborted();
    if (session && !isCurrent()) throw replaced();
  }

  let polledAtExpiry = false;
  try {
    for (;;) {
      assertActive();
      const now = Date.now();
      if (now >= pending.expiresAt) {
        // One last poll, so an approval given during the final interval still counts.
        if (polledAtExpiry) throw expiredDeviceLogin();
        polledAtExpiry = true;
      } else if (pending.nextPollAt && pending.nextPollAt > now) {
        if (session?.wait === false) {
          throw new DeviceLoginError('Still waiting for approval in the browser.', 'finish');
        }
        await sleep(Math.min(pending.nextPollAt, pending.expiresAt) - now, undefined, { signal });
        continue;
      }
      const result = await pollDeviceGrant(pending.deviceCode, signal);
      assertActive();
      if (typeof result !== 'string') {
        if (session) clearPendingDevice(session.profile, pending.deviceCode);
        return result;
      }
      if (result === 'unavailable' && session?.wait === false) {
        throw new DeviceLoginError('Sign-in temporarily unavailable.', 'finish');
      }
      if (result === 'slow_down') pending.interval += 5;
      pending.nextPollAt = Date.now() + pending.interval * 1000;
      if (session && !updatePendingDevice(pending, session.profile)) throw replaced();
    }
  } catch (err) {
    const resumable = err instanceof DeviceLoginError && err.nextStep === 'finish';
    if (session && !resumable) clearPendingDevice(session.profile, pending.deviceCode);
    throw signal?.aborted ? new AuthCancelledError() : err;
  }
}

function replaced(): Error {
  return new Error('Device sign-in was cancelled or replaced.');
}

function isPendingCode(profile: string | undefined, pending: PendingDevice): boolean {
  return readPendingDevice(profile)?.deviceCode === pending.deviceCode;
}

async function completeLogin(
  pending: PendingDevice,
  opts: LoginOptions & { wait?: boolean; workspace?: ExpectedWorkspace },
): Promise<AuthResult> {
  const tokens = await waitForApproval(pending, opts.signal, opts);
  const picked = readClaims(tokens.access_token).accountName;
  // Auth0's personal account option approves the device without selecting a workspace.
  if (!picked) {
    throw new DeviceLoginError(
      `Pick a workspace in the browser to sign in to Confidence. Not in a workspace yet? Create one at ${SIGNUP_URL}`,
      'restart',
    );
  }
  const expected = opts.workspace;
  if (expected && picked !== expected.name) {
    throw new DeviceLoginError(
      `You signed in to ${picked}, not ${expected.displayName}. Pick ${expected.displayName}.`,
      'restart',
    );
  }
  return saveSession(tokens, CLI_CLIENT_ID, opts.profile);
}

export async function finishDeviceLogin(
  opts: LoginOptions & { wait?: boolean } = {},
): Promise<AuthResult> {
  const pending = readPendingDevice(opts.profile);
  if (!pending?.deviceCode) throw expiredDeviceLogin();
  return completeLogin(pending, opts);
}

export async function authenticateWithDevice(
  opts: LoginOptions & PromptOptions & { workspace?: ExpectedWorkspace } = {},
): Promise<AuthResult> {
  const { prompt, pending } = await startLogin(opts);
  showPrompt(prompt, opts);
  return completeLogin(pending, opts);
}

/** Saves a device sign-in that already names a workspace, such as signup's identity, as the session. */
export function keepDeviceSession(accessToken: string, profile?: string): AuthResult {
  return saveSession({ access_token: accessToken }, CLI_CLIENT_ID, profile);
}

/** Keeps its code in memory, so it never replaces a pending login of the profile. */
export async function identifyWithDevice(opts: PromptOptions = {}): Promise<AuthResult> {
  const { prompt, pending } = await requestDeviceGrant(opts.signal);
  showPrompt(prompt, opts);
  return authResultFromToken((await waitForApproval(pending, opts.signal)).access_token);
}
