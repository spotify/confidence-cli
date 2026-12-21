import { useEffect, useEffectEvent, useState } from 'react';
import {
  describeAccountFailure,
  EMAIL_NOT_VERIFIED,
  suggestCompanyWebsite,
} from '@spotify-confidence/core';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import type { WizardEffects } from '../../lib/effects/types.js';
import { $session } from '../../store.js';
import type { WorkspacePhase } from './useCreateWorkspace.js';

export type SignupCheck = {
  phase: WorkspacePhase;
  problem: string | null;
  /** Suggested from the sign-up email, as the web app does. */
  suggestedWebsite: string | undefined;
};

/** Checks the sign-up token: an unverified email has to be verified before creating a workspace. */
export async function checkSignup(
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

type InitialWorkspace = {
  token: string | null;
  /** A workspace the signup sign-in picked that the user is already in. */
  existing: string | undefined;
};

function resolveWorkspace(): InitialWorkspace {
  const signup = $session.get().signup;
  return { token: signup?.token ?? null, existing: signup?.existingWorkspace };
}

/**
 * Reads the sign-up token once. Unless the user is already in a workspace, the sign-up is checked
 * on mount and `onChecked` receives the first question to ask.
 */
export function useInitialWorkspace(
  signal: AbortSignal,
  onChecked: (check: SignupCheck) => void,
): InitialWorkspace {
  const effects = useWizardEffects();
  const [resolved] = useState(resolveWorkspace);
  const reportCheck = useEffectEvent(onChecked);

  useEffect(
    function checkSignupOnMount() {
      if (resolved.existing) return;
      void checkSignup(effects, resolved.token, signal).then((check) => {
        if (!signal.aborted) reportCheck(check);
      });
    },
    [effects, resolved, signal],
  );

  return resolved;
}
