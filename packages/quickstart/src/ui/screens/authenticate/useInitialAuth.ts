import { useEffect, useState } from 'react';

import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import { store } from '../../store.js';

export function useInitialAuth(profile?: string) {
  const effects = useWizardEffects();
  const [existing, setExisting] = useState(() => effects.auth.loadExisting(profile));

  useEffect(function resetPreviousAttempt() {
    // On back navigation the previous session still needs confirmation.
    store.setAuthState({ status: 'idle' });
    store.setSignupToken(null);
  }, []);

  return { existing, dismissExisting: () => setExisting(null) };
}
