import { useEffect, useState } from 'react';
import {
  AuthCancelledError,
  type CreatedAccount,
  DISPLAY_NAME_RULES,
  describeAccountFailure,
  EMAIL_NOT_VERIFIED,
  isValidDisplayName,
  type SignupIdentity,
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

type Step = {
  phase: WorkspacePhase;
  problem?: string;
  /** Suggested from the sign-up email, as the web app does. */
  suggestedWebsite?: string;
};

/** Checks the sign-up token: an unverified email has to be verified before creating a workspace. */
async function checkSignup(
  effects: WizardEffects,
  token: string | undefined,
  signal: AbortSignal,
): Promise<Step> {
  if (!token) {
    const problem = describeAccountFailure({ reason: 'unauthorized', message: '' });
    return { phase: 'failed', problem };
  }
  const { emailVerified, email } = await effects.signup
    .userInfo(token, signal)
    .catch(() => ({ emailVerified: undefined, email: undefined }));
  const suggestedWebsite = suggestCompanyWebsite(email);
  return emailVerified === false
    ? { phase: 'verify-email', problem: EMAIL_NOT_VERIFIED, suggestedWebsite }
    : { phase: 'display-name', suggestedWebsite };
}

export function useCreateWorkspace() {
  const effects = useWizardEffects();
  const device = useDeviceSignIn();
  const { unmounted } = device;
  /** The sign-up, read once; `existing` is a workspace the user is already in. */
  const [{ token, existingWorkspace: existing }] = useState<Partial<SignupIdentity>>(
    () => $session.get().signup ?? {},
  );
  const [step, setStep] = useState<Step>({ phase: existing ? 'existing' : 'loading' });
  const [displayName, setDisplayName] = useState<string>();
  const [region, setRegion] = useState<Region>();
  const [website, setWebsite] = useState<string>();
  const [created, setCreated] = useState<CreatedAccount | null>(null);

  function ask(phase: WorkspacePhase, problem?: string) {
    setStep((last) => ({ ...last, phase, problem }));
  }

  useEffect(
    function checkOnMount() {
      if (!existing) void checkSignup(effects, token, unmounted).then(setStep);
    },
    [effects, existing, token, unmounted],
  );

  function checkVerified() {
    ask('loading');
    void checkSignup(effects, token, unmounted).then(setStep);
  }

  function signInToExisting() {
    if (!token) return;
    try {
      const state = effects.signup.signInToExisting(token, $session.get().profile);
      store.setAuthState({ ...state, mode: 'signup' });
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
    const details = { displayName: name, region: where, companyWebsite: website };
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
      .run((opts) => effects.signup.signIn(account, { ...opts, profile: $session.get().profile }))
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
        ask('failed', `Your workspace was created, but logging in to it failed: ${err.message}`);
      });
  }

  function retry() {
    if (created) return connect(created);
    if (existing) return signInToExisting();
    if (displayName && region) return create(displayName, region);
    checkVerified();
  }

  return {
    ...step,
    created,
    prompt: device.prompt,
    existing,
    signInToExisting,
    checkVerified,
    submitDisplayName,
    submitWebsite,
    submitRegion,
    retry,
    cancelConnect: device.cancel,
  };
}
