import { useRef, useState } from 'react';
import { AuthCancelledError, track } from '@spotify-confidence/core';
import type { AuthMode, AuthState } from '@spotify-confidence/shared-kernel';
import { useUnmountSignal } from '../../hooks/useUnmountSignal.js';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import type { DevicePrompt } from '../../lib/effects/types.js';
import { store, useSession } from '../../store.js';
import { useInitialAuth } from './useInitialAuth.js';
import { authFailed } from './telemetry-events.js';

export type AuthPhase =
  'has-existing' | 'choose-action' | 'waiting-browser' | 'authenticated' | 'failed';

export type AuthFlowState = {
  phase: AuthPhase;
  prompt: DevicePrompt | null;
  notice: string | null;
  workspace: string | null;
  mode: AuthMode;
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
  const [prompt, setPrompt] = useState<DevicePrompt | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<string | null>(initial.workspace);
  const { authState, profile } = useSession();
  const mode: AuthMode = authState.mode ?? 'login';
  const loginRef = useRef<AbortController | null>(null);

  function authenticated(state: AuthState) {
    store.setAuthState(state);
    setWorkspace(state.workspace ?? null);
    setPhase('authenticated');
  }

  function startAuth(mode: AuthMode) {
    store.setAuthState({ status: 'pending', mode });
    setPhase('waiting-browser');
    setPrompt(null);
    setNotice(null);

    const login = new AbortController();
    loginRef.current = login;

    const signal = AbortSignal.any([login.signal, unmounted]);
    effects.auth
      .login({
        profile,
        signal,
        onPrompt: ({ verificationUriComplete, userCode }) => {
          if (!signal.aborted) setPrompt({ verificationUriComplete, userCode });
        },
      })
      .then((state) => {
        signal.throwIfAborted();
        authenticated({ ...state, mode });
      })
      .catch((err) => {
        if (unmounted.aborted) return;
        if (err instanceof AuthCancelledError || login.signal.aborted) {
          store.setAuthState({ status: 'idle' });
          setPhase('choose-action');
          return;
        }
        store.setAuthState({ status: 'failed', mode });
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
    const existing = effects.auth.loadExisting(profile);
    if (existing && existing.token === authState.token) {
      authenticated(existing);
      return;
    }
    resetToChoose();
    setNotice('Your session expired or changed. Log in again.');
  }

  function resetToChoose() {
    setPhase('choose-action');
    setNotice(null);
    store.setAuthState({ status: 'idle' });
  }

  return {
    phase,
    prompt,
    notice,
    workspace,
    mode,
    startAuth,
    cancelAuth,
    confirmExisting,
    resetToChoose,
  };
}
