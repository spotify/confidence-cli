import { useEffect, useState } from 'react';
import { useUnmountSignal } from '../../hooks/useUnmountSignal.js';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import { detectAndStoreFramework } from '../../lib/framework-detection.js';
import { ScreenId } from '../../lib/session.js';
import { useSession, store } from '../../store.js';

export function useProjectDetection(): boolean {
  const effects = useWizardEffects();
  const unmounted = useUnmountSignal();
  const session = useSession();
  const [attempted, setAttempted] = useState(() => session.frameworkSource !== null);

  useEffect(
    function tryDetectFramework() {
      if (session.frameworkSource) return;

      void detectAndStoreFramework(session.projectDir, ScreenId.Welcome).then(
        function markAttempted() {
          if (unmounted.aborted) return;
          setAttempted(true);
        },
      );
    },
    [session.projectDir, session.frameworkSource, unmounted],
  );

  useEffect(
    function tryDetectProviders() {
      if (session.detectedProviders.length > 0) return;

      const providers = effects.detectProviders(session.projectDir);
      if (providers.length > 0) store.setDetectedProviders(providers);
    },
    [effects, session.projectDir, session.detectedProviders.length],
  );

  return attempted;
}
