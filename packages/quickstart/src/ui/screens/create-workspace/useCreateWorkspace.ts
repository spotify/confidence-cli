import { useEffect, useEffectEvent, useState } from 'react';
import {
  AuthCancelledError,
  type CreatedAccount,
  describeAccountFailure,
  DISPLAY_NAME_RULES,
  EMAIL_NOT_VERIFIED,
  isValidDisplayName,
  suggestCompanyWebsite,
  track,
} from '@spotify-confidence/core';
import type { Region } from '@spotify-confidence/shared-kernel';
import { useDeviceSignIn } from '../../hooks/useDeviceSignIn.js';
import { whileMounted } from '../../hooks/useUnmountSignal.js';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import type { WizardEffects } from '../../lib/effects/types.js';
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

type SignupCheck = {
  phase: WorkspacePhase;
  problem: string | null;
  /** Suggested from the sign-up email, as the web app does. */
  suggestedWebsite: string | undefined;
};

/** Checks the sign-up token: an unverified email has to be verified before creating a workspace. */
async function checkSignup(
  effects: WizardEffects,
  token: string | null,
  signal: AbortSignal,
): Promise<SignupCheck> {
  if (!token) {
    const problem = describeAccountFailure({ reason: 'unauthorized', message: '' });
    return { phase: 'failed', problem, suggestedWebsite: undefined };
  }
  const { emailVerified, email } = await effects.signup
    .userInfo(token, signal)
    .catch(() => ({ emailVerified: undefined, email: undefined }));
  const suggestedWebsite = suggestCompanyWebsite(email);
  return emailVerified === false
    ? { phase: 'verify-email', problem: EMAIL_NOT_VERIFIED, suggestedWebsite }
    : { phase: 'display-name', problem: null, suggestedWebsite };
}

export function useCreateWorkspace() {
  const effects = useWizardEffects();
  const device = useDeviceSignIn();
  const { unmounted } = device;
  /** The sign-up, read once; `existing` is a workspace the user is already in. */
  const [{ token, existing }] = useState(() => {
    const signup = $session.get().signup;
    return { token: signup?.token ?? null, existing: signup?.existingWorkspace };
  });
  const [phase, setPhase] = useState<WorkspacePhase>(existing ? 'existing' : 'loading');
  const [displayName, setDisplayName] = useState<string>();
  const [region, setRegion] = useState<Region>();
  const [suggestedWebsite, setSuggestedWebsite] = useState<string>();
  const [website, setWebsite] = useState<string>();
  const [created, setCreated] = useState<CreatedAccount | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  function ask(next: WorkspacePhase, message: string | null = null) {
    setProblem(message);
    setPhase(next);
  }

  function checkVerified() {
    ask('loading');
    showCheck();
  }

  function showCheck() {
    void whileMounted(unmounted, checkSignup(effects, token, unmounted)).then((check) => {
      setSuggestedWebsite(check.suggestedWebsite);
      ask(check.phase, check.problem);
    });
  }

  const checkOnMount = useEffectEvent(showCheck);
  useEffect(
    function checkSignupOnMount() {
      if (!existing) checkOnMount();
    },
    [existing],
  );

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
    if (!token) return;
    ask('creating');
    const details = {
      displayName: name,
      region: where,
      ...(website && { companyWebsite: website }),
    };
    whileMounted(unmounted, effects.signup.create(token, details, unmounted))
      .then((account) => {
        setCreated(account);
        connect(account);
      })
      .catch((err: unknown) => {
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
        store.setAuthState({ ...state, mode: 'signup' });
        store.setSignup(null);
        ask('ready');
      })
      .catch((err: Error) => {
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
    if (existing) return signInToExisting();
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
