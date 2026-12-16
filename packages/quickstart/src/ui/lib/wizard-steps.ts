import { SCREEN_TRANSITIONS } from './screen-transitions.js';
import { ScreenId } from './session.js';

/** One label per screen, shown in the task list and the debug log. */
export const SCREEN_LABELS: Record<ScreenId, string> = {
  [ScreenId.Welcome]: 'Welcome',
  [ScreenId.About]: 'About',
  [ScreenId.SelectFramework]: 'Select framework',
  [ScreenId.SystemCheck]: 'Check system',
  [ScreenId.SelectGoal]: 'Select features',
  [ScreenId.Authenticate]: 'Log in to Confidence',
  [ScreenId.CreateWorkspace]: 'Create workspace',
  [ScreenId.InstallPlugins]: 'Set up your agent',
  [ScreenId.ConnectTools]: 'Install MCPs',
  [ScreenId.OnboardProject]: 'Onboard project',
  [ScreenId.Done]: 'Done',
};

/** One row of the wizard's task list. */
export type TaskItem = {
  label: string;
  status: 'pending' | 'active' | 'done' | 'error';
};

export type WizardStep = Exclude<
  ScreenId,
  | ScreenId.Welcome
  | ScreenId.About
  | ScreenId.SelectFramework
  | ScreenId.CreateWorkspace
  | ScreenId.Done
>;

function followNext(from: ScreenId): WizardStep[] {
  const steps: WizardStep[] = [];
  for (let s: ScreenId = from; s !== ScreenId.Done;) {
    steps.push(s as WizardStep);
    const edges: Partial<Record<string, ScreenId>> = SCREEN_TRANSITIONS[s];
    if (!edges.next) break;
    s = edges.next;
  }
  return steps;
}

/** Screens listed in the wizard's task list: the `next` chain from the welcome screen's start. */
export const WIZARD_STEPS: readonly WizardStep[] = followNext(
  SCREEN_TRANSITIONS[ScreenId.Welcome].start,
);
