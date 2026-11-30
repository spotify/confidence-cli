import { ScreenId } from './session.js';

/** One label per screen, shown in the task list and the debug log. */
export const SCREEN_LABELS: Record<ScreenId, string> = {
  [ScreenId.Welcome]: 'Welcome',
  [ScreenId.About]: 'About',
  [ScreenId.SelectFramework]: 'Select framework',
  [ScreenId.SystemCheck]: 'Check system',
  [ScreenId.SelectGoal]: 'Select features',
  [ScreenId.Authenticate]: 'Log in to Confidence',
  [ScreenId.InstallPlugins]: 'Set up your agent',
  [ScreenId.ConnectTools]: 'Install MCPs',
  [ScreenId.OnboardProject]: 'Onboard project',
  [ScreenId.Done]: 'Done',
};

/** Screens listed in the wizard's task list, in flow order. */
export const WIZARD_STEPS = [
  ScreenId.SystemCheck,
  ScreenId.SelectGoal,
  ScreenId.Authenticate,
  ScreenId.InstallPlugins,
  ScreenId.ConnectTools,
  ScreenId.OnboardProject,
] as const;

export type WizardStep = (typeof WIZARD_STEPS)[number];
