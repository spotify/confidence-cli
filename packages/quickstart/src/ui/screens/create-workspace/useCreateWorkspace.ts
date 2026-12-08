import { useEffect, useRef, useState } from 'react';
import {
  AUTH_PASTE_TIMEOUT_MS,
  AuthCancelledError,
  type CreatedAccount,
  DISPLAY_NAME_RULES,
  describeAccountFailure,
  EMAIL_NOT_VERIFIED,
  isValidDisplayName,
  track,
} from '@spotify-confidence/core';
import type { Region } from '@spotify-confidence/shared-kernel';
import { usePastedCallback, type PastedCallback } from '../../hooks/usePastedCallback.js';
import { useUnmountSignal } from '../../hooks/useUnmountSignal.js';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import type { WizardEffects } from '../../lib/effects/types.js';
import { $session, store } from '../../store.js';
import { workspaceFailed } from './telemetry-events.js';

export type WorkspacePhase =
  | 'loading'
  | 'verify-email'
  | 'display-name'
  | 'region'
  | 'creating'
  | 'connecting'
  | 'ready'
  | 'failed';

export type CreateWorkspaceState = {
  phase: WorkspacePhase;
  /** Set once the workspace exists. */
  created: CreatedAccount | null;
  problem: string | null;
  checkVerified: () => void;
  submitDisplayName: (value: string) => void;
  submitRegion: (value: Region) => void;
  retry: () => void;
  cancelConnect: () => void;
  paste: Pick<PastedCallback, 'authUrl' | 'error' | 'attempt' | 'submit'>;
};

async function firstPhase(
  effects: WizardEffects,
  token: string | null,
  signal: AbortSignal,
): Promise<[WorkspacePhase, string | null]> {
  if (!token) return ['failed', describeAccountFailure({ reason: 'unauthorized', message: '' })];
  const { emailVerified } = await effects.auth
    .userInfo(token, signal)
    .catch(() => ({ emailVerified: undefined }));
  return emailVerified === false ? ['verify-email', EMAIL_NOT_VERIFIED] : ['display-name', null];
}

export function useCreateWorkspace(): CreateWorkspaceState {
  const effects = useWizardEffects();
  const unmounted = useUnmountSignal();
  const [phase, setPhase] = useState<WorkspacePhase>('loading');
  const [displayName, setDisplayName] = useState<string>();
  const [region, setRegion] = useState<Region>();
  const [created, setCreated] = useState<CreatedAccount | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const connectRef = useRef<AbortController | null>(null);
  const paste = usePastedCallback();
  const [token] = useState(() => $session.get().signupToken);

  function ask(next: WorkspacePhase, message: string | null = null) {
    setProblem(message);
    setPhase(next);
  }

  useEffect(
    function checkOnMount() {
      firstPhase(effects, token, unmounted).then(([next, message]) => {
        if (unmounted.aborted) return;
        setProblem(message);
        setPhase(next);
      });
    },
    [effects, token, unmounted],
  );

  function checkVerified() {
    ask('loading');
    firstPhase(effects, token, unmounted).then(([next, message]) => {
      if (!unmounted.aborted) ask(next, message);
    });
  }

  function submitDisplayName(value: string) {
    const name = value.trim();
    if (!isValidDisplayName(name)) return ask('display-name', DISPLAY_NAME_RULES);
    setDisplayName(name);
    ask('region');
  }

  function submitRegion(value: Region) {
    setRegion(value);
    if (displayName) create(displayName, value);
  }

  function create(name: string, where: Region) {
    if (!token) return;
    ask('creating');
    effects.accounts
      .create(token, { displayName: name, region: where }, unmounted)
      .then((result) => {
        if (unmounted.aborted) return;
        if (result.ok) {
          setCreated(result.account);
          return connect(result.account.loginId);
        }
        track(workspaceFailed());
        ask('failed', describeAccountFailure(result));
      })
      .catch((err: unknown) => {
        if (unmounted.aborted) return;
        track(workspaceFailed());
        const reason = err instanceof Error ? err.message : String(err);
        ask('failed', `Couldn't create your workspace: ${reason}`);
      });
  }

  function connect(loginId: string) {
    ask('connecting');
    paste.reset();
    const cancel = new AbortController();
    connectRef.current = cancel;
    const signal = AbortSignal.any([
      cancel.signal,
      unmounted,
      AbortSignal.timeout(AUTH_PASTE_TIMEOUT_MS),
    ]);
    effects.auth
      .login({ mode: 'login', organization: loginId, signal, ...paste.loginOptions })
      .then((state) => {
        if (unmounted.aborted) return;
        store.setAuthState({ ...state, mode: 'signup' });
        store.setSignupToken(null);
        ask('ready');
      })
      .catch((err) => {
        if (unmounted.aborted) return;
        if (cancel.signal.aborted) {
          return ask('failed', 'Your workspace was created. Log in to it to continue.');
        }
        track(workspaceFailed());
        const reason =
          err instanceof AuthCancelledError
            ? 'it timed out'
            : err instanceof Error
              ? err.message
              : String(err);
        ask('failed', `Your workspace was created, but logging in to it failed: ${reason}`);
      })
      .finally(() => {
        if (connectRef.current === cancel) connectRef.current = null;
      });
  }

  function cancelConnect() {
    connectRef.current?.abort();
  }

  function retry() {
    if (created) return connect(created.loginId);
    if (displayName && region) return create(displayName, region);
    checkVerified();
  }

  return {
    phase,
    created,
    problem,
    checkVerified,
    submitDisplayName,
    submitRegion,
    retry,
    cancelConnect,
    paste,
  };
}
