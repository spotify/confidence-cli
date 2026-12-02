import { useCallback, useMemo } from 'react';
import { CONFIDENCE_SITE_URL } from '@spotify-confidence/core';
import { WizardRouter } from './router.js';
import { SCREEN_TRANSITIONS } from './lib/screen-transitions.js';
import { ScreenContainer } from './components/ScreenContainer.js';
import { createScreens } from './screen-registry.js';
import { RouterContext } from './hooks/useRouter.js';
import { EffectsContext } from './hooks/useWizardEffects.js';
import { useTelemetry } from './hooks/useTelemetry.js';
import { createEffects } from './lib/effects/index.js';
import { $session } from './store.js';
import type { ScreenId } from './lib/session.js';

const TITLE_BAR = { title: 'Confidence by Spotify', url: CONFIDENCE_SITE_URL };

export function App() {
  const router = useMemo(() => new WizardRouter(SCREEN_TRANSITIONS), []);
  const screens = useMemo(() => createScreens(), []);
  const effects = useMemo(() => createEffects($session.get().dryRun), []);

  const completionFor = useCallback((screen: ScreenId) => screens[screen].completion, [screens]);

  useTelemetry(completionFor);

  return (
    <EffectsContext.Provider value={effects}>
      <RouterContext.Provider value={router}>
        <ScreenContainer screens={screens} titleBar={TITLE_BAR} />
      </RouterContext.Provider>
    </EffectsContext.Provider>
  );
}
