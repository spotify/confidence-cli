import { MainLayout } from '../../components/MainLayout.js';
import { TaskList } from '../../components/TaskList.js';
import { useTipRotation } from './useTipRotation.js';
import { useWizardTasks } from '../../hooks/useWizardTasks.js';
import { useTerminalSize } from '../../hooks/useTerminalSize.js';
import { tipsFitInViewport } from './layout-budget.js';
import { track } from '@spotify-confidence/core';
import { useAutoAdvance } from '../../hooks/useAutoAdvance.js';
import { useLogger } from '../../hooks/useLog.js';
import { useNavigation } from '../../hooks/useNavigation.js';
import { skipped } from '../../lib/log-messages.js';
import { $session, store, useSession } from '../../store.js';
import { useOnboardingProcess } from './useOnboardingProcess.js';
import { onboardingCancelled, onboardingCompleted } from './log-messages.js';
import * as te from './telemetry-events.js';
import {
  OnboardingLeftPanel,
  OnboardingBottomPrompt,
  MAX_VISIBLE_STATUS,
} from './components/index.js';
import { ScreenId } from '../../lib/session.js';

export function OnboardProjectScreen() {
  const session = useSession();
  const navigate = useNavigation(ScreenId.OnboardProject);
  const log = useLogger(ScreenId.OnboardProject);
  const { rows, columns } = useTerminalSize();
  const onboarding = useOnboardingProcess();
  const showTips = tipsFitInViewport(rows, columns, MAX_VISIBLE_STATUS + 1);
  const tip = useTipRotation(onboarding.phase === 'onboarding');

  useAutoAdvance({
    screen: ScreenId.OnboardProject,
    when: onboarding.phase === 'done',
    delay: 2000,
    onAdvance() {
      log(onboardingCompleted(onboarding.frameworkName, $session.get().codeChanges));
      track(te.onboardingCompleted());
    },
  });

  function handleCancel() {
    track(te.onboardingCancelled());
    onboarding.cancel();
    log(onboardingCancelled());
    store.setOnboardingOutcome('skipped');
    navigate.to('next');
  }

  function handleSkip() {
    track(te.onboardingSkipped());
    log(skipped());
    store.setOnboardingOutcome('skipped');
    navigate.to('next');
  }

  function handleRetry() {
    track(te.onboardingRetried());
    onboarding.retry();
  }

  function handleConfirmSkip() {
    track(te.onboardingConfirmSkipped());
    log(skipped());
    store.setOnboardingOutcome('skipped');
    navigate.to('skip');
  }

  function handleConfirmStart() {
    track(te.onboardingConfirmed());
    onboarding.confirmStart();
  }

  const tasks = useWizardTasks(
    ScreenId.OnboardProject,
    onboarding.phase === 'done' ? 'done' : onboarding.phase === 'error' ? 'error' : 'active',
  );

  return (
    <MainLayout
      main={
        <OnboardingLeftPanel
          phase={onboarding.phase}
          statusLines={onboarding.statusLines}
          error={onboarding.error}
          goals={session.onboardingGoals}
          ide={session.ide}
          showTips={showTips}
          tip={tip}
        />
      }
      aside={<TaskList tasks={tasks} />}
      prompt={
        <OnboardingBottomPrompt
          phase={onboarding.phase}
          goals={session.onboardingGoals}
          selectSdk={onboarding.selectSdk}
          onConfirmStart={handleConfirmStart}
          onConfirmSkip={handleConfirmSkip}
          onSkip={handleSkip}
          onRetry={handleRetry}
          onCancel={handleCancel}
        />
      }
    />
  );
}
