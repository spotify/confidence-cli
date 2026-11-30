import { useCallback, useRef, useState } from 'react';
import { type ChildProcess } from 'node:child_process';
import { buildOnboardingPrompt, REPORT_FILENAME } from '@features/onboarding/index.js';
import {
  detectFramework,
  getIntegration,
  extractCodeChanges,
  ProcessExitError,
  track,
} from '@spotify-confidence/core';
import type { OnboardingGoal } from '@spotify-confidence/shared-kernel';
import { useLogger } from '../../hooks/useLog.js';
import { ideOrDefault } from '../../lib/ide-config.js';
import { $session, store, isStaleSession } from '../../store.js';
import { useInitialOnboarding } from './useInitialOnboarding.js';

import type { StatusLine } from './status-line.js';
import {
  onboardingDryRun,
  onboardingExitError,
  onboardingExitSuccess,
  onboardingSpawnError,
  onboardingStarted,
  onboardingStderr,
  onboardingStdout,
} from './log-messages.js';
import { onboardingFailed } from './telemetry-events.js';
import { ScreenId } from '../../lib/session.js';

export type OnboardingPhase =
  'confirm' | 'detecting' | 'choose-sdk' | 'onboarding' | 'done' | 'error';

export type OnboardingProcess = {
  phase: OnboardingPhase;
  frameworkName: string | null;
  statusLines: StatusLine[];
  error: string | null;
  confirmStart: () => void;
  selectSdk: (id: string, label: string) => void;
  cancel: () => void;
  retry: () => void;
};

export function useOnboardingProcess(): OnboardingProcess {
  const log = useLogger(ScreenId.OnboardProject);
  const initial = useInitialOnboarding();
  const [phase, setPhase] = useState<OnboardingPhase>(initial.phase);
  const [statusLines, setStatusLines] = useState<StatusLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [frameworkName, setFrameworkName] = useState<string | null>(initial.frameworkName);
  const childRef = useRef<ChildProcess | null>(null);

  const addStatus = useCallback(function addStatus(
    text: string,
    type: StatusLine['type'] = 'info',
  ) {
    setStatusLines((prev) => [...prev, { text, type }]);
    store.setOnboardingStatus(text);
  }, []);

  const markComplete = useCallback(
    function markComplete(goals: OnboardingGoal[], lines?: string[]) {
      addStatus('', 'blank');
      addStatus('Project onboarding complete', 'success');
      store.setReportFile(REPORT_FILENAME);
      store.setCodeChanges(lines ? extractCodeChanges(lines) : dryRunCodeChanges(goals));
      setPhase('done');
    },
    [addStatus],
  );

  const start = useCallback(
    function start(fwName: string | null) {
      const s = $session.get();
      const isEmpty = s.isEmptyProject;
      const goals = s.onboardingGoals;
      const fw = fwName ?? 'React';
      setPhase('onboarding');
      addStatus(isEmpty ? 'Scaffolding sample app...' : 'Setting up Confidence...');

      if (s.dryRun) return startDryRun();
      startReal();

      function startDryRun() {
        log(onboardingDryRun(fw));
        const steps = buildDryRunSteps(fw, isEmpty, goals);

        let i = 0;
        const interval = setInterval(() => {
          if (i < steps.length) {
            addStatus(steps[i], 'info');
            log(onboardingStdout(steps[i]));
            i++;
          } else {
            clearInterval(interval);
            markComplete(goals);
          }
        }, 3000);
      }

      function startReal() {
        if (!isEmpty) addStatus(`Framework: ${fw}`);

        addStatus(isEmpty ? 'Integrating Confidence SDK...' : 'Analyzing project...');

        const ide = ideOrDefault(s.ide);
        const prompt = buildOnboardingPrompt({
          framework: fw,
          projectDir: s.projectDir,
          ide,
          isEmptyProject: isEmpty,
          goals,
          hasProviders: s.detectedProviders.length > 0,
        });

        log(onboardingStarted(fw, prompt));
        const integration = getIntegration(ide);

        const child = integration.runOnboarding(
          { prompt, projectDir: s.projectDir, token: s.authState.token },
          {
            onStatus(text) {
              addStatus(text, 'info');
            },
            onStdout(line) {
              log(onboardingStdout(line));
            },
            onStderr(text) {
              log(onboardingStderr(text));
            },
            onComplete(lines) {
              childRef.current = null;
              log(onboardingExitSuccess(lines.length));
              markComplete(goals, lines);
            },
            onError(message, err) {
              childRef.current = null;
              setError(message);
              addStatus(`Something went wrong: ${message}`, 'error');
              log(
                err instanceof ProcessExitError
                  ? onboardingExitError(err.code, message)
                  : onboardingSpawnError(message),
              );
              track(onboardingFailed());
              setPhase('error');
            },
          },
        );

        childRef.current = child;
      }
    },
    [log, addStatus, markComplete],
  );

  function beginOnboarding() {
    if (initial.needsSdkSelection) {
      store.setEmptyProject(true);
      setPhase('choose-sdk');
      return;
    }

    setPhase('detecting');
    const session = $session.get();

    if (session.dryRun || session.framework) {
      start(initial.frameworkName ?? session.framework);
      return;
    }

    const sessionId = session.sessionId;

    detectFramework(session.projectDir)
      .catch(() => null)
      .then(function handleDetection(fw) {
        if (isStaleSession(sessionId)) return;
        if (fw) {
          setFrameworkName(fw.name);
          store.setFramework(fw.id);
        }
        start(fw?.name ?? initial.frameworkName);
      });
  }

  function selectSdk(id: string, label: string) {
    setFrameworkName(label);
    store.setFramework(id, 'selected');
    start(label);
  }

  function cancel() {
    if (childRef.current) {
      childRef.current.kill();
      childRef.current = null;
    }
  }

  function retry() {
    setStatusLines([]);
    setError(null);
    start(frameworkName);
  }

  return {
    phase,
    frameworkName,
    statusLines,
    error,
    confirmStart: beginOnboarding,
    selectSdk,
    cancel,
    retry,
  };
}

const DRY_RUN_STEPS: Record<OnboardingGoal, string[]> = {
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

function buildDryRunSteps(fw: string, isEmpty: boolean, goals: OnboardingGoal[]): string[] {
  const detect = isEmpty ? ['Scaffolding sample app...'] : [`Detected framework: ${fw}`];
  return [
    ...detect,
    ...goals.flatMap((g) => DRY_RUN_STEPS[g]),
    `Generating ${REPORT_FILENAME} report...`,
  ];
}

const DRY_RUN_CODE_CHANGES: Record<OnboardingGoal, string[]> = {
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

function dryRunCodeChanges(goals: OnboardingGoal[]): string[] {
  return goals.flatMap((g) => DRY_RUN_CODE_CHANGES[g]);
}
