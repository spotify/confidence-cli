import { useEffect, useRef, useState } from 'react';
import {
  AuthCancelledError,
  type CreatedAccount,
  DISPLAY_NAME_RULES,
  describeAccountFailure,
  EMAIL_NOT_VERIFIED,
  isValidDisplayName,
  suggestCompanyWebsite,
  track,
} from '@spotify-confidence/core';
import type { Region } from '@spotify-confidence/shared-kernel';
import { useUnmountSignal } from '../../hooks/useUnmountSignal.js';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import type { DevicePrompt, WizardEffects } from '../../lib/effects/types.js';
import { $session, store } from '../../store.js';
import { workspaceFailed } from './telemetry-events.js';

export type WorkspacePhase =
  | 'loading'
  | 'verify-email'
  | 'display-name'
  | 'website'
  | 'region'
  | 'creating'
  | 'connecting'
  | 'ready'
  | 'failed';

export type CreateWorkspaceState = {
  phase: WorkspacePhase;
  /** Set once the workspace exists. */
  created: CreatedAccount | null;
  /** The device code to approve while connecting to the new workspace. */
  prompt: DevicePrompt | null;
  problem: string | null;
  /** Suggested from the sign-up email, as the web app does. */
  suggestedWebsite: string | undefined;
  checkVerified: () => void;
  submitDisplayName: (value: string) => void;
  submitWebsite: (value: string) => void;
  submitRegion: (value: Region) => void;
  retry: () => void;
  cancelConnect: () => void;
};

async function firstPhase(
  effects: WizardEffects,
  token: string | null,
  signal: AbortSignal,
): Promise<[WorkspacePhase, string | null, string | undefined]> {
  if (!token) {
    return ['failed', describeAccountFailure({ reason: 'unauthorized', message: '' }), undefined];
  }
  const { emailVerified, email } = await effects.auth
    .userInfo(token, signal)
    .catch(() => ({ emailVerified: undefined, email: undefined }));
  return emailVerified === false
    ? ['verify-email', EMAIL_NOT_VERIFIED, email]
    : ['display-name', null, email];
}

export function useCreateWorkspace(): CreateWorkspaceState {
  const effects = useWizardEffects();
  const unmounted = useUnmountSignal();
  const [phase, setPhase] = useState<WorkspacePhase>('loading');
  const [displayName, setDisplayName] = useState<string>();
  const [region, setRegion] = useState<Region>();
  const [email, setEmail] = useState<string>();
  const [website, setWebsite] = useState<string>();
  const [created, setCreated] = useState<CreatedAccount | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<DevicePrompt | null>(null);
  const connectRef = useRef<AbortController | null>(null);
  const [token] = useState(() => $session.get().signupToken);

  function ask(next: WorkspacePhase, message: string | null = null) {
    setProblem(message);
    setPhase(next);
  }

  useEffect(
    function checkOnMount() {
      firstPhase(effects, token, unmounted).then(([next, message, address]) => {
        if (unmounted.aborted) return;
        setEmail(address);
        setProblem(message);
        setPhase(next);
      });
    },
    [effects, token, unmounted],
  );

  function checkVerified() {
    ask('loading');
    firstPhase(effects, token, unmounted).then(([next, message, address]) => {
      if (unmounted.aborted) return;
      setEmail(address);
      ask(next, message);
    });
  }

  function submitDisplayName(value: string) {
    const name = value.trim();
    if (!isValidDisplayName(name)) return ask('display-name', DISPLAY_NAME_RULES);
    setDisplayName(name);
    ask('website');
  }

  function submitWebsite(value: string) {
    setWebsite(value.trim() || undefined);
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
      .create(
        token,
        { displayName: name, region: where, ...(website && { companyWebsite: website }) },
        unmounted,
      )
      .then((result) => {
        if (unmounted.aborted) return;
        if (result.ok) {
          setCreated(result.account);
          return connect(result.account);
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

  function connect(account: CreatedAccount) {
    ask('connecting');
    const cancel = new AbortController();
    connectRef.current = cancel;
    const signal = AbortSignal.any([cancel.signal, unmounted]);
    effects.auth
      .login({
        profile: $session.get().profile,
        signal,
        onPrompt: (auth) => {
          if (!signal.aborted) setPrompt(auth);
        },
      })
      .then((state) => {
        if (unmounted.aborted) return;
        if (state.workspace !== account.name) {
          track(workspaceFailed());
          return ask(
            'failed',
            `You signed in to ${state.workspace ?? 'another workspace'}, not ${account.displayName}. Try again and pick ${account.displayName}.`,
          );
        }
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
            ? 'it was cancelled'
            : err instanceof Error
              ? err.message
              : String(err);
        ask('failed', `Your workspace was created, but logging in to it failed: ${reason}`);
      })
      .finally(() => {
        if (connectRef.current === cancel) connectRef.current = null;
        if (!unmounted.aborted) setPrompt(null);
      });
  }

  function cancelConnect() {
    connectRef.current?.abort();
  }

  function retry() {
    if (created) return connect(created);
    if (displayName && region) return create(displayName, region);
    checkVerified();
  }

  return {
    phase,
    created,
    prompt,
    problem,
    suggestedWebsite: suggestCompanyWebsite(email),
    checkVerified,
    submitDisplayName,
    submitWebsite,
    submitRegion,
    retry,
    cancelConnect,
  };
}
