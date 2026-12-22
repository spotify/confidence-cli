import { useRef, useState } from 'react';
import {
  AuthCancelledError,
  type CreatedAccount,
  DISPLAY_NAME_RULES,
  isValidDisplayName,
  track,
} from '@spotify-confidence/core';
import type { Region } from '@spotify-confidence/shared-kernel';
import { useDeviceSignIn } from '../../hooks/useDeviceSignIn.js';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import type { DevicePrompt } from '../../lib/effects/types.js';
import { $session, store } from '../../store.js';
import { workspaceFailed } from './telemetry-events.js';
import { checkSignup, useInitialWorkspace, type SignupCheck } from './useInitialWorkspace.js';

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
  created: CreatedAccount | null;
  /** The device code to approve while connecting to the new workspace. */
  prompt: DevicePrompt | null;
  problem: string | null;
  existing: string | undefined;
  signInToExisting: () => void;
  suggestedWebsite: string | undefined;
  checkVerified: () => void;
  submitDisplayName: (value: string) => void;
  submitWebsite: (value: string) => void;
  submitRegion: (value: Region) => void;
  retry: () => void;
  cancelConnect: () => void;
};

export function useCreateWorkspace(): CreateWorkspaceState {
  const effects = useWizardEffects();
  const device = useDeviceSignIn();
  const { unmounted } = device;
  const { token, existing } = useInitialWorkspace(unmounted, showCheck);
  const [phase, setPhase] = useState<WorkspacePhase>(existing ? 'existing' : 'loading');
  const [displayName, setDisplayName] = useState<string>();
  const [region, setRegion] = useState<Region>();
  const [suggestedWebsite, setSuggestedWebsite] = useState<string>();
  const [website, setWebsite] = useState<string>();
  const [created, setCreated] = useState<CreatedAccount | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const creating = useRef(false);

  function ask(next: WorkspacePhase, message: string | null = null) {
    setProblem(message);
    setPhase(next);
  }

  function showCheck(check: SignupCheck) {
    setSuggestedWebsite(check.suggestedWebsite);
    ask(check.phase, check.problem);
  }

  function checkVerified() {
    ask('loading');
    void checkSignup(effects, token, unmounted).then((check) => {
      if (!unmounted.aborted) showCheck(check);
    });
  }

  function signInToExisting() {
    if (!token) return;
    try {
      store.setAuthState({
        ...effects.signup.signInToExisting(token, $session.get().profile),
        mode: 'signup',
      });
      store.setSignup(null);
      ask('ready');
    } catch (err: unknown) {
      track(workspaceFailed());
      const reason = err instanceof Error ? err.message : String(err);
      ask('failed', `Couldn't save your session: ${reason}`);
    }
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
    if (!token || creating.current) return;
    creating.current = true;
    ask('creating');
    effects.signup
      .create(
        token,
        { displayName: name, region: where, ...(website && { companyWebsite: website }) },
        unmounted,
      )
      .then((account) => {
        creating.current = false;
        if (unmounted.aborted) return;
        setCreated(account);
        connect(account);
      })
      .catch((err: unknown) => {
        creating.current = false;
        if (unmounted.aborted) return;
        track(workspaceFailed());
        const reason = err instanceof Error ? err.message : String(err);
        ask('failed', `Couldn't create your workspace: ${reason}`);
      });
  }

  function connect(account: CreatedAccount) {
    ask('connecting');
    device
      .run((opts) => effects.signup.signIn(account, { profile: $session.get().profile, ...opts }))
      .then((state) => {
        if (unmounted.aborted) return;
        store.setAuthState({ ...state, mode: 'signup' });
        store.setSignup(null);
        ask('ready');
      })
      .catch((err: Error) => {
        if (unmounted.aborted) return;
        if (err instanceof AuthCancelledError) {
          return ask('failed', 'Your workspace was created. Log in to it to continue.');
        }
        track(workspaceFailed());
        const reason = err.cause instanceof AuthCancelledError ? 'it was cancelled' : err.message;
        ask('failed', `Your workspace was created, but logging in to it failed: ${reason}`);
      });
  }

  function retry() {
    if (created) return connect(created);
    if (displayName && region) return create(displayName, region);
    checkVerified();
  }

  return {
    phase,
    created,
    prompt: device.prompt,
    problem,
    existing,
    signInToExisting,
    suggestedWebsite,
    checkVerified,
    submitDisplayName,
    submitWebsite,
    submitRegion,
    retry,
    cancelConnect: device.cancel,
  };
}
