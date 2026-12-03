import { ScreenId } from '../lib/session.js';
import {
  SCREEN_LABELS,
  WIZARD_STEPS,
  type TaskItem,
  type WizardStep,
} from '../lib/wizard-steps.js';
import { AUTH_COPY } from '../lib/auth-copy.js';
import { useSession } from '../store.js';

export function useWizardTasks(
  activeStep: WizardStep,
  activeStatus: TaskItem['status'],
): TaskItem[] {
  const { goalsPreset, authState } = useSession();
  const activeIndex = WIZARD_STEPS.indexOf(activeStep);

  return WIZARD_STEPS.flatMap((step, index) => {
    if (goalsPreset && step === ScreenId.SelectGoal) return [];
    const status = index < activeIndex ? 'done' : index === activeIndex ? activeStatus : 'pending';
    const label =
      step === ScreenId.Authenticate && authState.mode
        ? AUTH_COPY[authState.mode].stepLabel
        : SCREEN_LABELS[step];
    return [{ label, status }];
  });
}
