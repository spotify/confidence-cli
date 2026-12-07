import { useEffect, useState } from 'react';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import type { WizardEffects } from '../../lib/effects/index.js';
import type { WizardSession } from '../../lib/session.js';
import { useSession, store } from '../../store.js';
import type { OnboardingPhase } from './useOnboardingProcess.js';

export type InitialOnboarding = {
  phase: OnboardingPhase;
  frameworkName: string | null;
  needsSdkSelection: boolean;
};

export function useInitialOnboarding(): InitialOnboarding {
  const effects = useWizardEffects();
  const session = useSession();
  const [resolved] = useState(() => resolveOnboarding(effects, session));

  useEffect(
    function syncEmptyProject() {
      if (!resolved.directoryEmpty) return;
      store.setEmptyProject(true);
    },
    [resolved.directoryEmpty],
  );

  return resolved;
}

type ResolvedOnboarding = InitialOnboarding & {
  directoryEmpty: boolean;
};

function resolveOnboarding(effects: WizardEffects, session: WizardSession): ResolvedOnboarding {
  const directoryEmpty = effects.isProjectEmpty(session.projectDir);
  const needsSdkSelection = directoryEmpty && session.frameworkSource !== 'selected';

  return {
    phase: 'confirm',
    frameworkName: session.framework,
    needsSdkSelection,
    directoryEmpty,
  };
}
