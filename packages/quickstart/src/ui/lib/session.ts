import { randomUUID } from 'node:crypto';

import type { CheckResult } from '@spotify-confidence/core';
import type {
  AuthState,
  DetectedProvider,
  IdeId,
  OnboardingGoal,
} from '@spotify-confidence/shared-kernel';

export type WizardSession = {
  sessionId: string;
  currentScreen: ScreenId;
  /** e.g. "react", "nextjs", "node" */
  framework: string | null;
  frameworkSource: FrameworkSource | null;
  completedScreens: Set<ScreenId>;
  /** Shown by the debug overlay. */
  debugLog: DebugEntry[];
  /** When true, all side effects (auth, installs, onboarding) are simulated. */
  dryRun: boolean;
  /** When true, the debug log overlay is visible. */
  debug: boolean;
  projectDir: string;
  /** Keyed by check name. */
  systemChecks: Record<string, CheckResult>;
  authState: AuthState;
  ide: IdeId | null;
  /** IDEs that received plugin installations during this session. */
  pluginTargets: IdeId[];
  connectedMcps: string[];
  /** Whether the project directory was empty at the start of onboarding. */
  isEmptyProject: boolean;
  /** Competing feature-flag providers found in the project's dependencies. */
  detectedProviders: DetectedProvider[];
  onboardingGoals: OnboardingGoal[];
  /** Whether onboarding goals were provided via CLI flags at session creation. */
  goalsPreset: boolean;
  /** Latest status line emitted by the onboarding process. */
  onboardingStatus: string;
  /** Relative to the project dir, e.g. "CONFIDENCE_QUICKSTART.md". */
  reportFile: string | null;
  /** Summaries of files created or modified during onboarding. */
  codeChanges: string[];
};

export type FrameworkSource = 'detected' | 'selected';

export type DebugEntry = {
  screen: ScreenId;
  input: string;
  output: string;
};

export enum ScreenId {
  Welcome = 'welcome',
  About = 'about',
  SelectFramework = 'select-framework',
  SystemCheck = 'system-check',
  InstallPlugins = 'install-plugins',
  Authenticate = 'authenticate',
  ConnectTools = 'connect-tools',
  SelectGoal = 'select-goal',
  OnboardProject = 'onboard-project',
  Done = 'done',
}

export function createSession(opts?: {
  dryRun?: boolean;
  debug?: boolean;
  dir?: string;
  goals?: OnboardingGoal[];
  ide?: IdeId | null;
}): WizardSession {
  return {
    sessionId: randomUUID(),
    currentScreen: ScreenId.Welcome,
    framework: null,
    frameworkSource: null,
    completedScreens: new Set(),
    debugLog: [],
    dryRun: opts?.dryRun ?? false,
    debug: opts?.debug ?? false,
    projectDir: opts?.dir ?? process.cwd(),
    systemChecks: {},
    authState: { status: 'idle' },
    ide: opts?.ide ?? null,
    pluginTargets: [],
    connectedMcps: [],
    isEmptyProject: false,
    detectedProviders: [],
    onboardingGoals: opts?.goals ?? [],
    goalsPreset: (opts?.goals?.length ?? 0) > 0,
    onboardingStatus: '',
    reportFile: null,
    codeChanges: [],
  };
}
