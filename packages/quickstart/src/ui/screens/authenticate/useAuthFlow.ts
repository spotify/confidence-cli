import { useState } from 'react';

import { AuthCancelledError, track } from '@spotify-confidence/core';
import type { AuthMode, AuthState } from '@spotify-confidence/shared-kernel';

import { useDeviceSignIn } from '../../hooks/useDeviceSignIn.js';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import { $session, store, useSession } from '../../store.js';
import { useInitialAuth } from './useInitialAuth.js';
import { authFailed } from './telemetry-events.js';

export type AuthPhase =
  'has-existing' | 'choose-action' | 'waiting-browser' | 'authenticated' | 'failed';

function resolvePhase(status: AuthState['status'], existing: AuthState | null): AuthPhase {
  switch (status) {
    case 'idle':
      return existing ? 'has-existing' : 'choose-action';
    case 'pending':
      return 'waiting-browser';
    case 'authenticated':
    case 'failed':
      return status;
  }
}

export function useAuthFlow() {
  const effects = useWizardEffects();
  const device = useDeviceSignIn();
  const { authState, profile } = useSession();
  const { existing, dismissExisting } = useInitialAuth(profile);
  const [notice, setNotice] = useState<string | null>(null);

  async function startAuth(mode: AuthMode) {
    if ($session.get().authState.status === 'pending') return;
    resetToChoose();
    store.setAuthState({ status: 'pending', mode });

    try {
      if (mode === 'signup') {
        const signup = await device.run((opts) =>
          untilCancelled(opts.signal, effects.signup.start(opts)),
        );
        if (device.unmounted.aborted) return;
        store.setSignup(signup);
        store.setAuthState({ status: 'authenticated', mode });
        return;
      }
      const state = await device.run((opts) =>
        untilCancelled(opts.signal, effects.auth.login({ profile, ...opts })),
      );
      if (device.unmounted.aborted) return;
      store.setAuthState({ ...state, mode });
    } catch (err) {
      if (device.unmounted.aborted) return;
      if (err instanceof AuthCancelledError) {
        resetToChoose();
        return;
      }
      const error = err instanceof Error ? err.message : 'Authentication failed';
      store.setAuthState({ status: 'failed', error, mode });
      track(authFailed(mode));
    }
  }

  function confirmExisting() {
    if (existing?.token && effects.auth.loadExisting(profile)?.token === existing.token) {
      dismissExisting();
      store.setAuthState(existing);
      return;
    }
    resetToChoose();
    setNotice('Your session expired or changed. Log in again.');
  }

  function resetToChoose() {
    dismissExisting();
    store.setSignup(null);
    setNotice(null);
    store.setAuthState({ status: 'idle' });
  }

  return {
    phase: resolvePhase(authState.status, existing),
    prompt: device.prompt,
    notice,
    error: authState.error ?? null,
    workspace: (existing ?? authState).workspace ?? null,
    region: authState.region,
    mode: authState.mode,
    startAuth,
    cancelAuth: device.cancel,
    confirmExisting,
    resetToChoose,
  };
}

/** Cancelling here also discards a sign-in that finished meanwhile, so the user stays on this screen. */
async function untilCancelled<T>(signal: AbortSignal, step: Promise<T>): Promise<T> {
  const result = await step;
  signal.throwIfAborted();
  return result;
}
