import { useRef, useState } from 'react';

import { AuthCancelledError, COUNTRY_NOT_SUPPORTED, track } from '@spotify-confidence/core';
import type { AuthMode, AuthState } from '@spotify-confidence/shared-kernel';

import { useUnmountSignal } from '../../hooks/useUnmountSignal.js';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import type { DevicePrompt } from '../../lib/effects/types.js';
import { store, useSession } from '../../store.js';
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
  const unmounted = useUnmountSignal();
  const { authState, profile } = useSession();
  const { existing, dismissExisting } = useInitialAuth(profile);
  const [prompt, setPrompt] = useState<DevicePrompt | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const loginRef = useRef<AbortController | null>(null);

  async function startAuth(mode: AuthMode) {
    dismissExisting();
    store.setSignupToken(null);
    store.setAuthState({ status: 'pending', mode });
    setNotice(null);

    const login = new AbortController();
    loginRef.current = login;
    const signal = AbortSignal.any([login.signal, unmounted]);
    const onPrompt = (auth: DevicePrompt) => {
      if (!signal.aborted) setPrompt(auth);
    };
    try {
      if (mode === 'signup') {
        if (!(await effects.accounts.isCountrySupported(signal))) {
          throw new Error(COUNTRY_NOT_SUPPORTED);
        }
        const token = await effects.auth.identify({ signal, onPrompt });
        signal.throwIfAborted();
        store.setSignupToken(token);
        store.setAuthState({ status: 'authenticated', mode });
        return;
      }
      const state = await effects.auth.login({ profile, signal, onPrompt });
      signal.throwIfAborted();
      store.setAuthState({ ...state, mode });
    } catch (err) {
      if (unmounted.aborted) return;
      if (err instanceof AuthCancelledError || login.signal.aborted) {
        resetToChoose();
        return;
      }
      const error = err instanceof Error ? err.message : 'Authentication failed';
      store.setAuthState({ status: 'failed', error, mode });
      track(authFailed(mode));
    } finally {
      if (loginRef.current === login) loginRef.current = null;
      if (!unmounted.aborted) setPrompt(null);
    }
  }

  function confirmExisting() {
    if (existing?.token && effects.auth.isCurrent(existing.token, profile)) {
      dismissExisting();
      store.setAuthState(existing);
      return;
    }
    resetToChoose();
    setNotice('Your session expired or changed. Log in again.');
  }

  function resetToChoose() {
    dismissExisting();
    store.setSignupToken(null);
    setNotice(null);
    store.setAuthState({ status: 'idle' });
  }

  return {
    phase: resolvePhase(authState.status, existing),
    prompt,
    notice,
    error: authState.error ?? null,
    workspace: (existing ?? authState).workspace ?? null,
    region: authState.region,
    mode: authState.mode,
    startAuth,
    cancelAuth: () => loginRef.current?.abort(),
    confirmExisting,
    resetToChoose,
  };
}
