import { ONBOARDING_GOALS, type OnboardingGoal } from '@spotify-confidence/shared-kernel';
import type { PromptOption } from '../../components/PromptPanel.js';
import { isGoalAvailable } from '../../lib/goals.js';

export function goalOptionsFor(framework: string | null): PromptOption<OnboardingGoal>[] {
  return ONBOARDING_GOALS.filter((g) => isGoalAvailable(g, framework)).map((g) => ({
    label: g.label,
    value: g.id,
  }));
}

export type IncompatibleAction = 'continue' | 'quit';

const QUIT_OPTION: PromptOption<IncompatibleAction> = { label: 'Quit', value: 'quit' };

export function incompatibleOptions(
  droppedFeatures: string,
  canContinue: boolean,
): PromptOption<IncompatibleAction>[] {
  if (!canContinue) return [QUIT_OPTION];
  return [{ label: `Continue without ${droppedFeatures}`, value: 'continue' }, QUIT_OPTION];
}
