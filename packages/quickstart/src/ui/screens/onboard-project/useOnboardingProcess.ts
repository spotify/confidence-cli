import { useCallback, useRef, useState } from 'react';
import { buildOnboardingPrompt, REPORT_FILENAME } from '@features/onboarding/index.js';
import { ProcessExitError, track } from '@spotify-confidence/core';
import { useLogger } from '../../hooks/useLog.js';
import { useUnmountSignal } from '../../hooks/useUnmountSignal.js';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import { detectAndStoreFramework, FALLBACK_FRAMEWORK_NAME } from '../../lib/framework-detection.js';
import { ideOrDefault } from '../../lib/ide-config.js';
import { ScreenId } from '../../lib/session.js';
import { $session, store } from '../../store.js';
import { useInitialOnboarding } from './useInitialOnboarding.js';
import type { StatusLine } from './status-line.js';
import {
  onboardingExitError,
  onboardingExitSuccess,
  onboardingSpawnError,
  onboardingStarted,
  onboardingStderr,
  onboardingStdout,
} from './log-messages.js';
import { onboardingFailed } from './telemetry-events.js';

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
  const effects = useWizardEffects();
  const unmounted = useUnmountSignal();
  const log = useLogger(ScreenId.OnboardProject);
  const initial = useInitialOnboarding();
  const [phase, setPhase] = useState<OnboardingPhase>(initial.phase);
  const [statusLines, setStatusLines] = useState<StatusLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [frameworkName, setFrameworkName] = useState<string | null>(initial.frameworkName);
  const runRef = useRef<AbortController | null>(null);

  const addStatus = useCallback(function addStatus(
    text: string,
    type: StatusLine['type'] = 'info',
  ) {
    setStatusLines((prev) => [...prev, { text, type }]);
  }, []);

  const start = useCallback(
    function start(fwName: string | null) {
      const s = $session.get();
      const isEmpty = s.isEmptyProject;
      const goals = s.onboardingGoals;
      const fw = fwName ?? FALLBACK_FRAMEWORK_NAME;
      const ide = ideOrDefault(s.ide);
      setPhase('onboarding');
      addStatus(isEmpty ? 'Scaffolding sample app...' : 'Setting up Confidence...');

      const prompt = buildOnboardingPrompt({
        framework: fw,
        projectDir: s.projectDir,
        ide,
        isEmptyProject: isEmpty,
        goals,
        hasProviders: s.detectedProviders.length > 0,
      });
      log(onboardingStarted(fw, prompt));

      runRef.current?.abort();
      const run = new AbortController();
      runRef.current = run;
      const signal = AbortSignal.any([run.signal, unmounted]);

      effects.onboarding.run(
        {
          framework: fw,
          prompt,
          projectDir: s.projectDir,
          ide,
          isEmptyProject: isEmpty,
          goals,
          token: s.authState.token,
        },
        {
          onStatus(text) {
            if (signal.aborted) return;
            addStatus(text, 'info');
          },
          onStdout(line) {
            if (signal.aborted) return;
            log(onboardingStdout(line));
          },
          onStderr(text) {
            if (signal.aborted) return;
            log(onboardingStderr(text));
          },
          onComplete({ codeChanges, lineCount }) {
            if (signal.aborted) return;
            log(onboardingExitSuccess(lineCount));
            addStatus('', 'blank');
            addStatus('Project onboarding complete', 'success');
            store.setReportFile(REPORT_FILENAME);
            store.setCodeChanges(codeChanges);
            store.setOnboardingOutcome('completed');
            setPhase('done');
          },
          onError(message, err) {
            if (signal.aborted) return;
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
        signal,
      );
    },
    [effects, unmounted, log, addStatus],
  );

  function beginOnboarding() {
    if (initial.needsSdkSelection) {
      store.setEmptyProject(true);
      setPhase('choose-sdk');
      return;
    }

    setPhase('detecting');
    const session = $session.get();

    if (session.framework) {
      start(initial.frameworkName ?? session.framework);
      return;
    }

    void detectAndStoreFramework(session.projectDir, ScreenId.OnboardProject).then(
      function handleDetection(fw) {
        if (unmounted.aborted) return;
        if (fw) setFrameworkName(fw.name);
        start(fw?.name ?? initial.frameworkName);
      },
    );
  }

  function selectSdk(id: string, label: string) {
    setFrameworkName(label);
    store.setFramework(id, 'selected');
    start(label);
  }

  function cancel() {
    runRef.current?.abort();
    runRef.current = null;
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
