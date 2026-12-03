import { useEffect, useRef, useState } from 'react';
import {
  AUTH_TIMEOUT_MS,
  AuthCancelledError,
  DISPLAY_NAME_RULES,
  isValidDisplayName,
  type LoginMethod,
  LOGIN_ID_RULES,
  type NewAccount,
  isValidLoginId,
  suggestLoginIds,
  track,
} from '@spotify-confidence/core';
import type { Region } from '@spotify-confidence/shared-kernel';
import { useUnmountSignal } from '../../hooks/useUnmountSignal.js';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import { $session, store } from '../../store.js';
import { describeFailure } from './describe-failure.js';
import { workspaceFailed } from './telemetry-events.js';

export type WorkspacePhase =
  | 'loading'
  | 'login-id'
  | 'display-name'
  | 'region'
  | 'login-method'
  | 'admin-email'
  | 'creating'
  | 'verify-email'
  | 'connecting'
  | 'ready'
  | 'failed';

type Details = Partial<NewAccount>;

export type CreateWorkspaceState = {
  phase: WorkspacePhase;
  details: Details;
  suggestion: string | undefined;
  problem: string | null;
  submitLoginId: (value: string) => void;
  submitDisplayName: (value: string) => void;
  submitRegion: (value: Region) => void;
  submitLoginMethod: (value: LoginMethod) => void;
  submitAdminEmail: (value: string) => void;
  retry: () => void;
  cancelConnect: () => void;
};

export function useCreateWorkspace(): CreateWorkspaceState {
  const effects = useWizardEffects();
  const unmounted = useUnmountSignal();
  const [phase, setPhase] = useState<WorkspacePhase>('loading');
  const [details, setDetails] = useState<Details>({});
  const [suggestion, setSuggestion] = useState<string>();
  const [problem, setProblem] = useState<string | null>(null);
  const [created, setCreated] = useState<string>();
  const connectRef = useRef<AbortController | null>(null);
  const [token] = useState(() => $session.get().authState.token ?? '');

  useEffect(
    function loadSignupEmail() {
      effects.auth
        .email(token)
        .catch(() => undefined)
        .then((email) => {
          if (unmounted.aborted) return;
          setSuggestion(email ? suggestLoginIds(email)[0] : undefined);
          setDetails((d) => ({ ...d, adminEmail: email }));
          setPhase('login-id');
        });
    },
    [effects, token, unmounted],
  );

  function ask(next: WorkspacePhase, message: string | null = null) {
    setProblem(message);
    setPhase(next);
  }

  function submitLoginId(value: string) {
    const loginId = value.trim() || suggestion || '';
    if (!isValidLoginId(loginId)) return ask('login-id', LOGIN_ID_RULES);
    effects.accounts
      .isLoginIdAvailable(loginId)
      .catch(() => true)
      .then((available) => {
        if (unmounted.aborted) return;
        if (!available) return ask('login-id', `"${loginId}" is taken. Choose another.`);
        const next = { ...details, loginId };
        setDetails(next);
        if (next.displayName) create(next);
        else ask('display-name');
      });
  }

  function submitDisplayName(value: string) {
    const displayName = value.trim();
    if (!isValidDisplayName(displayName)) return ask('display-name', DISPLAY_NAME_RULES);
    setDetails((d) => ({ ...d, displayName }));
    ask('region');
  }

  function submitRegion(region: Region) {
    setDetails((d) => ({ ...d, region }));
    ask('login-method');
  }

  function submitLoginMethod(loginMethod: LoginMethod) {
    const next = { ...details, loginMethod };
    setDetails(next);
    if (next.adminEmail) create(next);
    else ask('admin-email');
  }

  function submitAdminEmail(value: string) {
    const adminEmail = value.trim();
    if (!adminEmail.includes('@')) return ask('admin-email', 'Enter an email address.');
    const next = { ...details, adminEmail };
    setDetails(next);
    create(next);
  }

  function create(account: Details) {
    ask('creating');
    effects.accounts
      .create(token, account as NewAccount, unmounted)
      .then((result) => {
        if (unmounted.aborted) return;
        if (result.ok) {
          setCreated(result.account.loginId);
          return connect(result.account.loginId);
        }
        const message = describeFailure(result.reason, result.message);
        switch (result.reason) {
          case 'name-taken':
            return ask('login-id', message);
          case 'work-email-required':
            return ask('admin-email', message);
          case 'email-not-verified':
            return ask('verify-email', message);
          default:
            track(workspaceFailed());
            return ask('failed', message);
        }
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
    const cancel = new AbortController();
    connectRef.current = cancel;
    const signal = AbortSignal.any([
      cancel.signal,
      unmounted,
      AbortSignal.timeout(AUTH_TIMEOUT_MS),
    ]);
    effects.auth
      .loginToWorkspace(loginId, signal)
      .then((state) => {
        if (unmounted.aborted) return;
        store.setAuthState({ ...state, mode: 'signup' });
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
    if (created) connect(created);
    else if (details.loginId && details.displayName && details.region && details.loginMethod)
      create(details);
    else ask('login-id');
  }

  return {
    phase,
    details,
    suggestion,
    problem,
    submitLoginId,
    submitDisplayName,
    submitRegion,
    submitLoginMethod,
    submitAdminEmail,
    retry,
    cancelConnect,
  };
}
