import { useCallback, useEffect, useState } from 'react';
import type { IdeId } from '@spotify-confidence/shared-kernel';
import { track } from '@spotify-confidence/core';
import { useLogger } from '../../hooks/useLog.js';
import { useUnmountSignal } from '../../hooks/useUnmountSignal.js';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import { failed } from '../../lib/log-messages.js';
import { ScreenId } from '../../lib/session.js';
import { $session, store } from '../../store.js';
import { pluginInstallFailed, pluginIdeRestoredFromConfig } from './telemetry-events.js';

export type PluginPhase =
  'detecting' | 'already-installed' | 'choose-ide' | 'installing' | 'updating' | 'done' | 'error';

export type PluginInstallState = {
  phase: PluginPhase;
  detected: IdeId[];
  error: string | null;
  selectIde: (ide: IdeId) => void;
};

export function usePluginInstall(): PluginInstallState {
  const effects = useWizardEffects();
  const unmounted = useUnmountSignal();
  const log = useLogger(ScreenId.InstallPlugins);
  const [savedIde] = useState(() => $session.get().ide);
  const [phase, setPhase] = useState<PluginPhase>('detecting');
  const [detected, setDetected] = useState<IdeId[]>([]);
  const [error, setError] = useState<string | null>(null);

  const install = useCallback(
    function install(ide: IdeId, update: boolean) {
      store.setIde(ide);
      effects.plugins.rememberIde(ide);
      setPhase(update ? 'updating' : 'installing');

      effects.plugins
        .install({ ide, projectDir: $session.get().projectDir, update }, unmounted)
        .then(() => {
          if (unmounted.aborted) return;
          store.setPluginTargets([ide]);
          setPhase('done');
        })
        .catch((err) => {
          if (unmounted.aborted) return;
          setError(err instanceof Error ? err.message : 'Plugin setup failed');
          track(pluginInstallFailed());
          setPhase('error');
        });
    },
    [effects, unmounted],
  );

  useEffect(
    function detectPlugins() {
      effects.plugins
        .detect($session.get().projectDir)
        .catch((err): IdeId[] => {
          log(failed('Detect installed plugins', err));
          return [];
        })
        .then(function applyDetection(ides) {
          if (unmounted.aborted) return;
          setDetected(ides);
          if (ides.length > 0) store.setPluginTargets(ides);

          if (savedIde) {
            track(pluginIdeRestoredFromConfig(savedIde));
            install(savedIde, ides.includes(savedIde));
            return;
          }
          setPhase(ides.length > 0 ? 'already-installed' : 'choose-ide');
        });
    },
    [effects, unmounted, log, savedIde, install],
  );

  const selectIde = useCallback(
    function selectIde(ide: IdeId) {
      install(ide, detected.includes(ide));
    },
    [install, detected],
  );

  return { phase, error, detected, selectIde };
}
