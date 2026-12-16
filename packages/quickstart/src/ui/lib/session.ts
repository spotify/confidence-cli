import { randomUUID } from 'node:crypto';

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
  debugLog: DebugEntry[];
  /** When true, all side effects (auth, installs, onboarding) are simulated. */
  dryRun: boolean;
  debug: boolean;
  profile?: string;
  projectDir: string;
  authState: AuthState;
  /** Sign-up token from the first device sign-in; it has no workspace, so it never goes in `authState`. */
  signupToken: string | null;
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
  /** How the onboarding step ended; null until it has. */
  onboardingOutcome: OnboardingOutcome | null;
  /** Relative to the project dir; set to `REPORT_FILENAME` from `@features/onboarding`. */
  reportFile: string | null;
  /** Summaries of files created or modified during onboarding. */
  codeChanges: string[];
};

export type FrameworkSource = 'detected' | 'selected';

export type OnboardingOutcome = 'completed' | 'skipped';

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
  CreateWorkspace = 'create-workspace',
  ConnectTools = 'connect-tools',
  SelectGoal = 'select-goal',
  OnboardProject = 'onboard-project',
  Done = 'done',
}

export type StoreOptions = {
  dryRun?: boolean;
  debug?: boolean;
  profile?: string;
  dir?: string;
  goals?: OnboardingGoal[];
};

export function createSession(opts?: StoreOptions & { ide?: IdeId | null }): WizardSession {
  return {
    sessionId: randomUUID(),
    currentScreen: ScreenId.Welcome,
    framework: null,
    frameworkSource: null,
    completedScreens: new Set(),
    debugLog: [],
    dryRun: opts?.dryRun ?? false,
    debug: opts?.debug ?? false,
    profile: opts?.profile,
    projectDir: opts?.dir ?? process.cwd(),
    authState: { status: 'idle' },
    signupToken: null,
    ide: opts?.ide ?? null,
    pluginTargets: [],
    connectedMcps: [],
    isEmptyProject: false,
    detectedProviders: [],
    onboardingGoals: opts?.goals ?? [],
    goalsPreset: (opts?.goals?.length ?? 0) > 0,
    onboardingOutcome: null,
    reportFile: null,
    codeChanges: [],
  };
}
