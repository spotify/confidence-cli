import { useRef, useState } from 'react';
import { authenticate, refreshAccessToken, track } from '@spotify-confidence/core';
import type { AuthMode } from '@spotify-confidence/shared-kernel';
import { $session, store, useSession } from '../../store.js';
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
  startAuth: (mode: AuthMode) => void;
  cancelAuth: () => void;
  confirmExisting: () => void;
  resetToChoose: () => void;
};

export function useAuthFlow(): AuthFlowState {
  const initial = useInitialAuth();
  const [phase, setPhase] = useState<AuthPhase>(initial.phase);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<string | null>(initial.workspace);
  const mode: AuthMode = useSession().authState.mode ?? 'login';
  const abortRef = useRef<AbortController | null>(null);

  function startAuth(mode: AuthMode) {
    store.setAuthState({ status: 'pending', mode });
    setPhase('waiting-browser');
    setError(null);
    setNotice(null);

    if ($session.get().dryRun) return startDryRunAuth(mode);
    startRealAuth(mode);
  }

  function startDryRunAuth(mode: AuthMode) {
    const timer = setTimeout(() => {
      store.setAuthState({
        status: 'authenticated',
        region: 'EU',
        workspace: 'demo@example.com',
        mode,
      });
      setWorkspace('demo@example.com');
      setPhase('authenticated');
    }, 2000);
    abortRef.current = {
      abort: () => {
        clearTimeout(timer);
        store.setAuthState({ status: 'idle' });
        setPhase('choose-action');
      },
    } as unknown as AbortController;
  }

  function startRealAuth(mode: AuthMode) {
    const controller = new AbortController();
    abortRef.current = controller;

    authenticate({ mode, signal: controller.signal })
      .then((result) => {
        store.setAuthState({
          status: 'authenticated',
          token: result.accessToken,
          refreshToken: result.refreshToken,
          region: result.region,
          workspace: result.workspace,
          mode,
        });
        setWorkspace(result.workspace ?? null);
        setPhase('authenticated');
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : 'Authentication failed';
        if (msg === 'Authentication cancelled') {
          store.setAuthState({ status: 'idle' });
          setPhase('choose-action');
          return;
        }
        setError(msg);
        store.setAuthState({ status: 'failed', error: msg, mode });
        track(authFailed(mode));
        setPhase('failed');
      })
      .finally(() => {
        abortRef.current = null;
      });
  }

  function cancelAuth() {
    abortRef.current?.abort();
  }

  function confirmExisting() {
    setPhase('checking');
    setError(null);

    if ($session.get().dryRun) return confirmDryRun();
    confirmReal();

    function confirmDryRun() {
      setPhase('authenticated');
    }

    function confirmReal() {
      refreshAccessToken()
        .then((result) => {
          store.setAuthState({
            status: 'authenticated',
            token: result.accessToken,
            refreshToken: result.refreshToken,
            region: result.region,
            workspace: result.workspace,
          });
          setWorkspace(result.workspace ?? null);
          setPhase('authenticated');
        })
        .catch(() => {
          store.setAuthState({ status: 'idle' });
          setNotice('Your session expired. Log in again.');
          track(authRefreshFailed());
          setPhase('choose-action');
        });
    }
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
    startAuth,
    cancelAuth,
    confirmExisting,
    resetToChoose,
  };
}
