import { randomUUID } from 'node:crypto';
import type {
  AuthState,
  IdeId,
  OnboardingGoal,
  DetectedProvider,
} from '@spotify-confidence/shared-kernel';
import type { CheckResult } from '../system/check-result.js';

export type WizardSession = {
  /** Unique identifier for this wizard run. */
  sessionId: string;
  /** Screen the wizard is currently displaying. */
  currentScreen: ScreenId;
  /**
   * Detected or user-selected framework identifier.
   * @example "react", "nextjs", "node"
   */
  framework: string | null;
  /** How the framework value was obtained — auto-detected or manually selected. */
  frameworkSource: FrameworkSource | null;
  /** Screens the user has already passed through in this session. */
  completedScreens: Set<ScreenId>;
  /** Chronological log of user interactions, used by the debug overlay. */
  debugLog: DebugEntry[];
  /** When true, all side effects (auth, installs, onboarding) are simulated. */
  dryRun: boolean;
  /** When true, the debug log overlay is visible. */
  debug: boolean;
  /** Absolute path to the project being onboarded. */
  projectDir: string;
  /**
   * Results of prerequisite checks keyed by check name.
   * @example { "node": { name: "node", found: true, version: "24.1.0" } }
   */
  systemChecks: Record<string, CheckResult>;
  /** Current authentication state and credentials. */
  authState: AuthState;
  /** IDE the user chose for the onboarding flow. */
  ide: IdeId | null;
  /** IDEs that received plugin installations during this session. */
  pluginTargets: IdeId[];
  /**
   * MCP server names that were successfully connected.
   * @see {@link ScreenId.ConnectTools}
   */
  connectedMcps: string[];
  /** Whether the project directory was empty at the start of onboarding. */
  isEmptyProject: boolean;
  /** Competing feature-flag providers found in the project's dependencies. */
  detectedProviders: DetectedProvider[];
  /** Goals the user selected for the onboarding session. */
  onboardingGoals: OnboardingGoal[];
  /** Whether onboarding goals were provided via CLI flags at session creation. */
  goalsPreset: boolean;
  /** Latest status line emitted by the onboarding process. */
  onboardingStatus: string;
  /**
   * Path to the generated quickstart report, relative to the project dir.
   * @example "CONFIDENCE_QUICKSTART.md"
   */
  reportFile: string | null;
  /**
   * Human-readable summaries of files created or modified during onboarding.
   * @example ["Added @spotify-confidence/sdk", "Created confidence.config.ts"]
   */
  codeChanges: string[];
};

export type FrameworkSource = 'detected' | 'selected';

export type DebugEntry = {
  screen: ScreenId;
  input: string;
  output: string;
};

export type { AuthState } from '@spotify-confidence/shared-kernel';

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
