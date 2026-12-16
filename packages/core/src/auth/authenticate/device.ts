import { setTimeout as sleep } from 'node:timers/promises';
import { SIGNUP_URL } from '@spotify-confidence/shared-kernel';
import { canOpenBrowser, openBrowser } from '../../system/browser.js';
import {
  clearPendingDevice,
  readPendingDevice,
  writePendingDevice,
  type PendingDevice,
} from '../credentials/pending.js';
import { AuthCancelledError, DeviceLoginError } from '../errors.js';
import { extractAccountName } from '../jwt.js';
import { CLI_CLIENT_ID } from './constants.js';
import {
  expired,
  pollDeviceGrant,
  requestDeviceGrant,
  type DeviceAuthorization,
} from './device-grant.js';
import { saveSession, toAuthResult, type AuthResult } from './tokens.js';

export type { DeviceAuthorization };

type LoginOptions = { profile?: string; signal?: AbortSignal };
type PromptOptions = {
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
 * newer sign-in or logout replaces it. Signup's sign-in lives only in memory.
 */
type PendingStore = { kind: 'saved'; profile?: string; wait?: boolean } | { kind: 'memory' };

async function waitForApproval(pending: PendingDevice, store: PendingStore, signal?: AbortSignal) {
  const session = store.kind === 'saved' ? store : undefined;
  function isCurrent() {
    return session && readPendingDevice(session.profile)?.deviceCode === pending.deviceCode;
  }

  function assertActive() {
    signal?.throwIfAborted();
    if (session && !isCurrent()) throw new Error('Device sign-in was cancelled or replaced.');
  }

  let polledAtExpiry = false;
  try {
    for (;;) {
      assertActive();
      const now = Date.now();
      if (now >= pending.expiresAt) {
        // One last poll, so an approval given during the final interval still counts.
        if (polledAtExpiry) throw expired();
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
        if (session && isCurrent()) clearPendingDevice(session.profile);
        return result;
      }
      if (result === 'unavailable' && session?.wait === false) {
        throw new DeviceLoginError('Sign-in temporarily unavailable.', 'finish');
      }
      if (result === 'slow_down') pending.interval += 5;
      pending.nextPollAt = Date.now() + pending.interval * 1000;
      if (session) writePendingDevice(pending, session.profile);
    }
  } catch (err) {
    if (!signal?.aborted && err instanceof DeviceLoginError && err.nextStep === 'finish') throw err;
    if (session && isCurrent()) clearPendingDevice(session.profile);
    if (signal?.aborted) throw new AuthCancelledError();
    throw err;
  }
}

async function completeLogin(
  pending: PendingDevice,
  opts: LoginOptions & { wait?: boolean },
): Promise<AuthResult> {
  const tokens = await waitForApproval(pending, { kind: 'saved', ...opts }, opts.signal);
  // Auth0's personal account option approves the device without selecting a workspace.
  if (!extractAccountName(tokens.access_token)) {
    throw new DeviceLoginError(
      `Pick a workspace in the browser to sign in to Confidence. Not in a workspace yet? Create one at ${SIGNUP_URL}`,
      'restart',
    );
  }
  return saveSession(tokens, CLI_CLIENT_ID, opts.profile);
}

export async function finishDeviceLogin(
  opts: LoginOptions & { wait?: boolean } = {},
): Promise<AuthResult> {
  const pending = readPendingDevice(opts.profile);
  if (!pending?.deviceCode) throw expired();
  return completeLogin(pending, opts);
}

export async function authenticateWithDevice(
  opts: LoginOptions & PromptOptions = {},
): Promise<AuthResult> {
  const { prompt, pending } = await startLogin(opts);
  showPrompt(prompt, opts);
  return completeLogin(pending, opts);
}

/** Signup only needs proof of identity. It must not replace a pending workspace login. */
export async function identifyWithDevice(opts: PromptOptions = {}): Promise<AuthResult> {
  const { prompt, pending } = await requestDeviceGrant(opts.signal);
  showPrompt(prompt, opts);
  return toAuthResult(await waitForApproval(pending, { kind: 'memory' }, opts.signal));
}
