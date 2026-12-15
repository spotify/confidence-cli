import { useEffect, useState } from 'react';
import type { AuthState } from '@spotify-confidence/shared-kernel';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import type { WizardEffects } from '../../lib/effects/index.js';
import { store, $session } from '../../store.js';
import type { AuthPhase } from './useAuthFlow.js';

type ResolvedAuth = {
  phase: AuthPhase;
  workspace: string | null;
  authState: AuthState | null;
};

function resolveAuth(effects: WizardEffects): ResolvedAuth {
  const existing = effects.auth.loadExisting($session.get().profile);
  if (!existing) return { phase: 'choose-action', workspace: null, authState: null };
  return { phase: 'has-existing', workspace: existing.workspace ?? null, authState: existing };
}

export type InitialAuth = {
  phase: AuthPhase;
  workspace: string | null;
};

export function useInitialAuth(): InitialAuth {
  const effects = useWizardEffects();
  const [resolved] = useState(() => resolveAuth(effects));

  useEffect(
    function syncInitialAuthState() {
      if (!resolved.authState) return;
      store.setAuthState(resolved.authState);
    },
    [resolved.authState],
  );

  return { phase: resolved.phase, workspace: resolved.workspace };
}
