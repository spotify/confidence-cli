import { setTimeout as sleep } from 'node:timers/promises';

import {
  AuthCancelledError,
  type CheckResult,
  type CreatedAccount,
  createdAccountFor,
  MCP_SERVER_NAMES,
  needsNode,
  type NewAccount,
  type McpStatusMap,
} from '@spotify-confidence/core';
import { type AuthState, type OnboardingGoal, noop } from '@spotify-confidence/shared-kernel';
import { REPORT_FILENAME } from '#features/onboarding/index.js';

import type { DevicePrompt, OnboardingRunInput, WizardEffects } from './types.js';

const DEMO_AUTH: AuthState = {
  status: 'authenticated',
  region: 'EU',
  workspace: 'accounts/demo',
};

const CHECKS: CheckResult[] = [
  { name: 'Node.js', found: true, version: 'v20.0.0' },
  { name: 'Git', found: true, version: '2.40.0', optional: true },
];

const LOGIN_DELAY_MS = 2000;
const CREATE_ACCOUNT_DELAY_MS = 1500;
const PLUGIN_INSTALL_DELAY_MS = 1000;
const MCP_CONNECT_DELAY_MS = 1000;
const ONBOARDING_STEP_MS = 3000;

const ONBOARDING_STEPS: Record<OnboardingGoal, string[]> = {
  'feature-flags': [
    'Determining appropriate SDK...',
    'Installing @spotify-confidence/sdk...',
    'Generating Confidence configuration...',
    'Creating feature flag example...',
  ],
  'session-recordings': [
    'Setting up recording policy...',
    'Installing session recording SDK...',
    'Adding session recording provider...',
    'Configuring privacy settings...',
  ],
  'event-tracking': [
    'Scanning for existing event tracking...',
    'Identifying trackable events...',
    'Creating event definitions...',
    'Adding track() calls...',
    'Verifying event pipeline...',
  ],
};

const CODE_CHANGES: Record<OnboardingGoal, string[]> = {
  'feature-flags': [
    'Added @spotify-confidence/sdk',
    'Created confidence.config.ts — SDK configuration',
    'Created feature flag example',
  ],
  'session-recordings': [
    'Created recording policy with targeting key',
    'Added @spotify-confidence/session-recording',
    'Added session recording provider',
  ],
  'event-tracking': [
    'Created event definitions with entity references',
    'Added confidence.track() calls',
  ],
};

function onboardingSteps({ framework, isEmptyProject, goals }: OnboardingRunInput): string[] {
  return [
    isEmptyProject ? 'Scaffolding sample app...' : `Detected framework: ${framework}`,
    ...goals.flatMap((g) => ONBOARDING_STEPS[g]),
    `Generating ${REPORT_FILENAME} report...`,
  ];
}

function notInstalled(): McpStatusMap {
  return Object.fromEntries(
    MCP_SERVER_NAMES.map((name) => [name, 'not-installed']),
  ) as McpStatusMap;
}

async function fakeDeviceSignIn({
  signal,
  onPrompt,
}: {
  signal: AbortSignal;
  onPrompt: (auth: DevicePrompt) => void;
}): Promise<void> {
  onPrompt({
    verificationUriComplete: 'https://example.invalid/device?code=DRY-RUN',
    userCode: 'DRY-RUN',
  });
  try {
    await sleep(LOGIN_DELAY_MS, undefined, { signal });
  } catch {
    throw new AuthCancelledError();
  }
}

async function fakeCreate(
  _token: string,
  account: NewAccount,
  signal: AbortSignal,
): Promise<CreatedAccount> {
  await sleep(CREATE_ACCOUNT_DELAY_MS, undefined, { signal });
  return createdAccountFor(account, 'demo');
}

/** Simulates every side effect with canned data and delays; touches nothing on disk or network. */
export const dryRunEffects: WizardEffects = {
  checkSystem: (framework) =>
    Promise.resolve(CHECKS.filter((c) => c.name !== 'Node.js' || needsNode(framework))),
  isProjectEmpty: () => false,
  detectProviders: () => [],

  auth: {
    loadExisting: () => null,
    isCurrent: () => false,
    async login(opts) {
      await fakeDeviceSignIn(opts);
      return DEMO_AUTH;
    },
  },

  signup: {
    async start(opts) {
      await fakeDeviceSignIn(opts);
      return 'dry-run-signup-token';
    },
    userInfo: () => Promise.resolve({ email: 'demo@example.com', emailVerified: true }),
    existingWorkspace: () => undefined,
    signInToExisting: () => DEMO_AUTH,
    create: fakeCreate,
    async signIn(_account, opts) {
      await fakeDeviceSignIn(opts);
      return DEMO_AUTH;
    },
  },

  plugins: {
    detect: () => Promise.resolve([]),
    install: (_opts, signal) => sleep(PLUGIN_INSTALL_DELAY_MS, undefined, { signal }),
    rememberIde: noop,
  },

  mcp: {
    detect: () => Promise.resolve({ statuses: notInstalled(), preference: null }),
    register: () => Promise.resolve(),
    verify: (_name, _token, signal) =>
      sleep(MCP_CONNECT_DELAY_MS, 'connected' as const, { signal }),
    savePreference: noop,
  },

  onboarding: {
    run(input, callbacks, signal) {
      const steps = onboardingSteps(input);
      let i = 0;
      const interval = setInterval(function nextStep() {
        if (i < steps.length) {
          callbacks.onStatus(steps[i]);
          callbacks.onStdout(steps[i]);
          i++;
          return;
        }
        clearInterval(interval);
        callbacks.onComplete({
          codeChanges: input.goals.flatMap((g) => CODE_CHANGES[g]),
          lineCount: steps.length,
        });
      }, ONBOARDING_STEP_MS);

      signal.addEventListener('abort', () => clearInterval(interval), { once: true });
    },
  },
};
