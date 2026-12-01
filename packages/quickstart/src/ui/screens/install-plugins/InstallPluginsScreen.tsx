import { useMemo } from 'react';
import { track, getOfferedIntegrations } from '@spotify-confidence/core';
import type { IdeId } from '@spotify-confidence/shared-kernel';

import { MainLayout } from '../../components/MainLayout.js';
import { TaskList } from '../../components/TaskList.js';
import { useAutoAdvance } from '../../hooks/useAutoAdvance.js';
import { useLogger } from '../../hooks/useLog.js';
import { useQuit } from '../../hooks/useQuit.js';
import { useWizardTasks } from '../../hooks/useWizardTasks.js';
import { $session } from '../../store.js';
import { usePluginInstall } from './usePluginInstall.js';
import {
  pluginsAlreadyInstalled,
  pluginInstalled,
  pluginExitedAfterError,
} from './log-messages.js';
import * as te from './telemetry-events.js';
import { type ErrorAction } from './actions.js';
import { BottomPrompt, MainContent } from './components/index.js';
import { ScreenId } from '../../lib/session.js';

export function InstallPluginsScreen() {
  const log = useLogger(ScreenId.InstallPlugins);
  const quit = useQuit();
  const { phase, detected, error, selectIde } = usePluginInstall();
  // Offered IDEs depend on the saved config and PATH, so they are only re-read when detection changes.
  const offered = useMemo(() => getOfferedIntegrations(detected), [detected]);

  useAutoAdvance({
    screen: ScreenId.InstallPlugins,
    when: phase === 'done',
    delay: 1500,
    onAdvance() {
      log(pluginInstalled($session.get().ide));
      track(te.pluginInstallCompleted());
    },
  });

  function handleIdeSelect(value: IdeId) {
    if (detected.includes(value)) {
      log(pluginsAlreadyInstalled(detected));
      track(te.pluginsAlreadyDetected());
    }

    track(te.pluginIdeSelected(value));
    selectIde(value);
  }

  function handleError(value: ErrorAction) {
    if (value === 'exit') {
      log(pluginExitedAfterError(error));
      track(te.pluginExitedAfterError());
      return quit(1);
    }

    const ide = $session.get().ide;
    if (ide) selectIde(ide);
  }

  const tasks = useWizardTasks(
    ScreenId.InstallPlugins,
    phase === 'done' || phase === 'already-installed'
      ? 'done'
      : phase === 'error'
        ? 'error'
        : 'active',
  );

  return (
    <MainLayout
      main={<MainContent phase={phase} detected={detected} error={error} offered={offered} />}
      aside={<TaskList tasks={tasks} />}
      prompt={
        <BottomPrompt
          phase={phase}
          detected={detected}
          offered={offered}
          onSelect={handleIdeSelect}
          onError={handleError}
        />
      }
    />
  );
}
