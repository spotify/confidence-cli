import { useEffect, useRef, useState } from 'react';
import {
  AuthCancelledError,
  type CreatedAccount,
  type SignInAfterCreateFailed,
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
  | 'existing'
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
  /** A workspace the signup sign-in picked that the user is already in. */
  existing: string | undefined;
  signInToExisting: () => void;
  createNew: () => void;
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
  const { emailVerified, email } = await effects.signup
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
  const [suggestedWebsite, setSuggestedWebsite] = useState<string>();
  const [website, setWebsite] = useState<string>();
  const [created, setCreated] = useState<CreatedAccount | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<DevicePrompt | null>(null);
  const connectRef = useRef<AbortController | null>(null);
  const [token] = useState(() => $session.get().signupToken);
  const [existing] = useState(() => (token ? effects.signup.existingWorkspace(token) : undefined));
  const [createAnyway, setCreateAnyway] = useState(false);

  function ask(next: WorkspacePhase, message: string | null = null) {
    setProblem(message);
    setPhase(next);
  }

  function check() {
    firstPhase(effects, token, unmounted).then(([next, message, address]) => {
      if (unmounted.aborted) return;
      setSuggestedWebsite(suggestCompanyWebsite(address));
      ask(next === 'display-name' && existing && !createAnyway ? 'existing' : next, message);
    });
  }

  function checkVerified() {
    ask('loading');
    check();
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(check, []);

  function signInToExisting() {
    if (!token) return;
    store.setAuthState({
      ...effects.signup.signInToExisting(token, $session.get().profile),
      mode: 'signup',
    });
    store.setSignupToken(null);
    ask('ready');
  }

  function createNew() {
    setCreateAnyway(true);
    ask('display-name');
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
    effects.signup
      .create(
        token,
        { displayName: name, region: where, ...(website && { companyWebsite: website }) },
        unmounted,
      )
      .then((account) => {
        if (unmounted.aborted) return;
        setCreated(account);
        connect(account);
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
    effects.signup
      .signIn(account, {
        profile: $session.get().profile,
        signal,
        onPrompt: (auth) => {
          if (!signal.aborted) setPrompt(auth);
        },
      })
      .then((state) => {
        if (unmounted.aborted) return;
        store.setAuthState({ ...state, mode: 'signup' });
        store.setSignupToken(null);
        ask('ready');
      })
      .catch((err: SignInAfterCreateFailed) => {
        if (unmounted.aborted) return;
        if (cancel.signal.aborted) {
          return ask('failed', 'Your workspace was created. Log in to it to continue.');
        }
        track(workspaceFailed());
        const reason = err.cause instanceof AuthCancelledError ? 'it was cancelled' : err.message;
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
    existing,
    signInToExisting,
    createNew,
    suggestedWebsite,
    checkVerified,
    submitDisplayName,
    submitWebsite,
    submitRegion,
    retry,
    cancelConnect,
  };
}
