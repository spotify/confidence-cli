import type { TaskItem } from '../components/TaskList.js';
import { ScreenId } from '../lib/session.js';
import { SCREEN_LABELS, WIZARD_STEPS, type WizardStep } from '../lib/wizard-steps.js';
import { useSession } from '../store.js';

export function useWizardTasks(
  activeStep: WizardStep,
  activeStatus: TaskItem['status'],
): TaskItem[] {
  const { goalsPreset } = useSession();
  const activeIndex = WIZARD_STEPS.indexOf(activeStep);

  return WIZARD_STEPS.flatMap((step, index) => {
    if (goalsPreset && step === ScreenId.SelectGoal) return [];
    const status = index < activeIndex ? 'done' : index === activeIndex ? activeStatus : 'pending';
    return [{ label: SCREEN_LABELS[step], status }];
  });
}
