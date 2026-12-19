import type {
  CheckResult,
  CreatedAccount,
  DeviceAuthorization,
  McpConnectOpts,
  McpPreference,
  McpServerName,
  McpServerStatus,
  McpStatusMap,
  NewAccount,
  UserInfo,
} from '@spotify-confidence/core';
import type {
  AuthState,
  DetectedProvider,
  IdeId,
  OnboardingGoal,
} from '@spotify-confidence/shared-kernel';

export type DevicePrompt = Pick<DeviceAuthorization, 'verificationUriComplete' | 'userCode'>;

export type McpDetection = {
  statuses: McpStatusMap;
  preference: McpPreference | null;
};

export type OnboardingRunInput = {
  framework: string;
  prompt: string;
  projectDir: string;
  ide: IdeId;
  isEmptyProject: boolean;
  goals: OnboardingGoal[];
};

export type OnboardingRunCallbacks = {
  onStatus: (text: string) => void;
  onStdout: (line: string) => void;
  onStderr: (text: string) => void;
  onComplete: (result: { codeChanges: string[]; lineCount: number }) => void;
  /** `error` is a `ProcessExitError` when the agent exits with a non-zero code. */
  onError: (message: string, error: Error) => void;
};

/**
 * Every side effect the wizard performs. One implementation talks to the real
 * system, the other simulates it for `--dry-run`. Work started with a signal
 * stops (timers cleared, child processes killed) when the signal aborts.
 */
export type WizardEffects = {
  /** Checks the tools setting up `framework` needs (Node.js only for JS/TS). */
  checkSystem: (framework: string | null) => Promise<CheckResult[]>;
  isProjectEmpty: (projectDir: string) => boolean;
  detectProviders: (projectDir: string) => DetectedProvider[];
  auth: {
    loadExisting: (profile?: string) => AuthState | null;
    isCurrent: (token: string, profile?: string) => boolean;
    login: (opts: {
      profile?: string;
      onPrompt: (auth: DevicePrompt) => void;
      signal: AbortSignal;
    }) => Promise<AuthState>;
  };
  signup: {
    /** Checks the country, then signs in without a workspace. Returns its token; nothing is saved. */
    start: (opts: {
      onPrompt: (auth: DevicePrompt) => void;
      signal: AbortSignal;
    }) => Promise<string>;
    userInfo: (token: string, signal: AbortSignal) => Promise<UserInfo>;
    /** The workspace the signup sign-in picked, if the user is already in one. */
    existingWorkspace: (token: string) => string | undefined;
    /** Signs in to that workspace with the signup token instead of creating one. */
    signInToExisting: (token: string, profile?: string) => AuthState;
    create: (token: string, account: NewAccount, signal: AbortSignal) => Promise<CreatedAccount>;
    /** Throws `SignInAfterCreateFailed`, also when another workspace is picked. */
    signIn: (
      account: CreatedAccount,
      opts: {
        profile?: string;
        onPrompt: (auth: DevicePrompt) => void;
        signal: AbortSignal;
      },
    ) => Promise<AuthState>;
  };

  plugins: {
    detect: (projectDir: string) => Promise<IdeId[]>;
    install: (
      opts: { ide: IdeId; projectDir: string; update: boolean },
      signal: AbortSignal,
    ) => Promise<void>;
    rememberIde: (ide: IdeId) => void;
  };
  mcp: {
    detect: (ide: IdeId, projectDir: string) => Promise<McpDetection>;
    register: (ide: IdeId, opts: McpConnectOpts) => Promise<void>;
    verify: (
      name: McpServerName,
      token: string | undefined,
      signal: AbortSignal,
    ) => Promise<McpServerStatus>;
    savePreference: (preference: McpPreference) => void;
  };
  onboarding: {
    run: (
      input: OnboardingRunInput,
      callbacks: OnboardingRunCallbacks,
      signal: AbortSignal,
    ) => void;
  };
};
