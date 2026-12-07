import {
  getGoal,
  type GoalDescriptor,
  type OnboardingGoal,
} from '@spotify-confidence/shared-kernel';
import { track } from '@spotify-confidence/core';
import { useNavigation } from '../../hooks/useNavigation.js';
import { useAutoAdvance } from '../../hooks/useAutoAdvance.js';
import { useLogger } from '../../hooks/useLog.js';
import { incompatibleGoals } from '../../lib/goals.js';
import { store, useSession } from '../../store.js';
import { goalsChosen, goalsIncompatible } from './log-messages.js';
import * as te from './telemetry-events.js';
import { ScreenId } from '../../lib/session.js';

export type GoalSelection = {
  framework: string | null;
  incompatible: GoalDescriptor[];
  compatibleGoals: OnboardingGoal[];
  incompatiblePreset: boolean;
  submitGoals: (values: OnboardingGoal[]) => void;
  continueWithCompatibleGoals: () => void;
};

function goalLabels(goals: OnboardingGoal[]): string {
  return goals.map((g) => getGoal(g).label).join(', ');
}

export function useGoalSelection(): GoalSelection {
  const session = useSession();
  const navigate = useNavigation(ScreenId.SelectGoal);
  const log = useLogger(ScreenId.SelectGoal);

  const incompatible = incompatibleGoals(session.onboardingGoals, session.framework);
  const compatibleGoals = session.onboardingGoals.filter(
    (g) => !incompatible.some((i) => i.id === g),
  );
  const incompatiblePreset = session.goalsPreset && incompatible.length > 0;

  useAutoAdvance({
    screen: ScreenId.SelectGoal,
    when: session.goalsPreset && !incompatiblePreset,
    delay: 0,
    onAdvance() {
      const goals = session.onboardingGoals;
      track(te.goalsSelected(goals));
      log(goalsChosen(goalLabels(goals)));
    },
  });

  function submitGoals(values: OnboardingGoal[]) {
    if (values.length === 0) return;

    store.setOnboardingGoals(values);
    track(te.goalsSelected(values));
    log(goalsChosen(goalLabels(values)));
    navigate.to('next');
  }

  function continueWithCompatibleGoals() {
    const framework = session.framework ?? 'unknown';
    log(goalsIncompatible(incompatible, framework));
    track(te.goalsIncompatibleContinued(incompatible, framework));

    if (compatibleGoals.length > 0) {
      store.setOnboardingGoals(compatibleGoals);
      track(te.goalsSelected(compatibleGoals));
      log(goalsChosen(goalLabels(compatibleGoals)));
      navigate.to('next');
    }
  }

  return {
    framework: session.framework,
    incompatible,
    compatibleGoals,
    incompatiblePreset,
    submitGoals,
    continueWithCompatibleGoals,
  };
}
