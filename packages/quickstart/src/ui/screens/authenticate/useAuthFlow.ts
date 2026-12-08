import { useRef, useState } from 'react';
import { AuthCancelledError, COUNTRY_NOT_SUPPORTED, track } from '@spotify-confidence/core';
import type { AuthMode, AuthState } from '@spotify-confidence/shared-kernel';
import { usePastedCallback, type PastedCallback } from '../../hooks/usePastedCallback.js';
import { useUnmountSignal } from '../../hooks/useUnmountSignal.js';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import { store, useSession } from '../../store.js';
import { useInitialAuth } from './useInitialAuth.js';
import { authFailed, authRefreshFailed } from './telemetry-events.js';

export type AuthPhase =
  'checking' | 'has-existing' | 'choose-action' | 'waiting-browser' | 'authenticated' | 'failed';

export type AuthFlowState = {
  phase: AuthPhase;
  error: string | null;
  notice: string | null;
  workspace: string | null;
  mode: AuthMode;
  paste: Pick<PastedCallback, 'authUrl' | 'error' | 'attempt' | 'submit'>;
  startAuth: (mode: AuthMode) => void;
  cancelAuth: () => void;
  confirmExisting: () => void;
  resetToChoose: () => void;
};

export function useAuthFlow(): AuthFlowState {
  const effects = useWizardEffects();
  const unmounted = useUnmountSignal();
  const initial = useInitialAuth();
  const [phase, setPhase] = useState<AuthPhase>(initial.phase);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<string | null>(initial.workspace);
  const mode: AuthMode = useSession().authState.mode ?? 'login';
  const loginRef = useRef<AbortController | null>(null);
  const paste = usePastedCallback();

  function authenticated(state: AuthState) {
    store.setAuthState(state);
    setWorkspace(state.workspace ?? null);
    setPhase('authenticated');
  }

  function signedUp(state: AuthState) {
    store.setSignupToken(state.token ?? null);
    store.setAuthState({ status: 'pending', mode: 'signup' });
    setPhase('authenticated');
  }

  async function countryCheck(mode: AuthMode, signal: AbortSignal) {
    if (mode !== 'signup') return;
    if (!(await effects.accounts.isCountrySupported(signal)))
      throw new Error(COUNTRY_NOT_SUPPORTED);
  }

  function startAuth(mode: AuthMode) {
    store.setAuthState({ status: 'pending', mode });
    setPhase('waiting-browser');
    setError(null);
    setNotice(null);
    paste.reset();

    const login = new AbortController();
    loginRef.current = login;

    const signal = AbortSignal.any([login.signal, unmounted]);
    countryCheck(mode, signal)
      .then(() => effects.auth.login({ mode, signal, ...paste.loginOptions }))
      .then((state) => {
        if (unmounted.aborted) return;
        if (mode === 'signup') return signedUp(state);
        authenticated({ ...state, mode });
      })
      .catch((err) => {
        if (unmounted.aborted) return;
        if (err instanceof AuthCancelledError || login.signal.aborted) {
          store.setAuthState({ status: 'idle' });
          setPhase('choose-action');
          return;
        }
        const msg = err instanceof Error ? err.message : 'Authentication failed';
        setError(msg);
        store.setAuthState({ status: 'failed', error: msg, mode });
        track(authFailed(mode));
        setPhase('failed');
      })
      .finally(() => {
        if (loginRef.current === login) loginRef.current = null;
      });
  }

  function cancelAuth() {
    loginRef.current?.abort();
  }

  function confirmExisting() {
    setPhase('checking');
    setError(null);

    effects.auth
      .refresh()
      .then((state) => {
        if (unmounted.aborted) return;
        authenticated(state);
      })
      .catch(() => {
        if (unmounted.aborted) return;
        store.setAuthState({ status: 'idle' });
        setNotice('Your session expired. Log in again.');
        track(authRefreshFailed());
        setPhase('choose-action');
      });
  }

  function resetToChoose() {
    setPhase('choose-action');
    setNotice(null);
    store.setAuthState({ status: 'idle' });
  }

  return {
    phase,
    error,
    notice,
    workspace,
    mode,
    paste,
    startAuth,
    cancelAuth,
    confirmExisting,
    resetToChoose,
  };
}
