import { setTimeout as sleep } from 'node:timers/promises';

import {
  AuthCancelledError,
  type CheckResult,
  MCP_SERVER_NAMES,
  type McpStatusMap,
} from '@spotify-confidence/core';
import { type AuthState, type OnboardingGoal, noop } from '@spotify-confidence/shared-kernel';
import { REPORT_FILENAME } from '@features/onboarding/index.js';

import type { OnboardingRunInput, WizardEffects } from './types.js';

const DEMO_AUTH: AuthState = {
  status: 'authenticated',
  region: 'EU',
  workspace: 'demo@example.com',
};

const CHECKS: CheckResult[] = [
  { name: 'Node.js', found: true, version: 'v20.0.0' },
  { name: 'Git', found: true, version: '2.40.0' },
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

/** Simulates every side effect with canned data and delays; touches nothing on disk or network. */
export const dryRunEffects: WizardEffects = {
  checkSystem: () => Promise.resolve(CHECKS),
  isProjectEmpty: () => false,
  detectProviders: () => [],

  auth: {
    loadExisting: () => null,
    async login(_mode, signal) {
      try {
        await sleep(LOGIN_DELAY_MS, undefined, { signal });
      } catch {
        throw new AuthCancelledError();
      }
      return DEMO_AUTH;
    },
    refresh: () => Promise.resolve(DEMO_AUTH),
    email: () => Promise.resolve('demo@example.com'),
    async loginToWorkspace(loginId, signal) {
      try {
        await sleep(LOGIN_DELAY_MS, undefined, { signal });
      } catch {
        throw new AuthCancelledError();
      }
      return { ...DEMO_AUTH, workspace: loginId };
    },
  },

  accounts: {
    isLoginIdAvailable: () => Promise.resolve(true),
    async create(_token, account, signal) {
      await sleep(CREATE_ACCOUNT_DELAY_MS, undefined, { signal });
      const { loginId, displayName } = account;
      return { ok: true, account: { name: `accounts/${loginId}`, loginId, displayName } };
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
