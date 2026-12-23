import { useState } from 'react';
import { AuthCancelledError, track } from '@spotify-confidence/core';
import type { AuthMode } from '@spotify-confidence/shared-kernel';
import { useDeviceSignIn } from '../../hooks/useDeviceSignIn.js';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import { store, useSession } from '../../store.js';
import { useInitialAuth } from './useInitialAuth.js';
import { authCancelled, authFailed } from './telemetry-events.js';

export type AuthPhase =
  'has-existing' | 'choose-action' | 'waiting-browser' | 'authenticated' | 'failed';

export function useAuthFlow() {
  const effects = useWizardEffects();
  const device = useDeviceSignIn();
  const { authState, profile } = useSession();
  const { existing, dismissExisting } = useInitialAuth(profile);
  const [notice, setNotice] = useState<string | null>(null);

  async function startAuth(mode: AuthMode) {
    resetToChoose();
    store.setAuthState({ status: 'pending', mode });

    try {
      if (mode === 'signup') {
        store.setSignup(await device.run(effects.signup.start));
        store.setAuthState({ status: 'authenticated', mode });
      } else {
        const state = await device.run((opts) => effects.auth.login({ ...opts, profile }));
        store.setAuthState({ ...state, mode });
      }
    } catch (err) {
      if (err instanceof AuthCancelledError) {
        track(authCancelled(mode));
        return resetToChoose();
      }
      const error = err instanceof Error ? err.message : 'Authentication failed';
      store.setAuthState({ status: 'failed', error, mode });
      track(authFailed(mode));
    }
  }

  function confirmExisting() {
    if (existing?.token && effects.auth.loadExisting(profile)?.token === existing.token) {
      dismissExisting();
      store.setAuthState(existing);
      return;
    }
    resetToChoose();
    setNotice('Your session expired or changed. Log in again.');
  }

  function resetToChoose() {
    dismissExisting();
    store.setSignup(null);
    setNotice(null);
    store.setAuthState({ status: 'idle' });
  }

  const { status } = authState;
  const choosing = existing ? 'has-existing' : 'choose-action';
  const phase: AuthPhase =
    status === 'idle' ? choosing : status === 'pending' ? 'waiting-browser' : status;
  return {
    phase,
    prompt: device.prompt,
    notice,
    error: authState.error ?? null,
    workspace: (existing ?? authState).workspace ?? null,
    mode: authState.mode,
    startAuth,
    cancelAuth: device.cancel,
    confirmExisting,
    resetToChoose,
  };
}
