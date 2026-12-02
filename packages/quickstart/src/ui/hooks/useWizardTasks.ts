import { ScreenId } from '../lib/session.js';
import {
  SCREEN_LABELS,
  WIZARD_STEPS,
  type TaskItem,
  type WizardStep,
} from '../lib/wizard-steps.js';
import { useSession } from '../store.js';

const SIGNUP_STEP_LABEL = 'Create Confidence account';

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
      step === ScreenId.Authenticate && authState.mode === 'signup'
        ? SIGNUP_STEP_LABEL
        : SCREEN_LABELS[step];
    return [{ label, status }];
  });
}
