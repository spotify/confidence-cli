import { useCallback, useEffect, useState } from 'react';
import type { CheckResult } from '@spotify-confidence/core';
import { useLogger } from '../../hooks/useLog.js';
import { useUnmountSignal } from '../../hooks/useUnmountSignal.js';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import { failed } from '../../lib/log-messages.js';
import { ScreenId } from '../../lib/session.js';

export type SystemCheckState = {
  checks: CheckResult[];
  running: boolean;
  allPassed: boolean;
  hasFailed: boolean;
  retry: () => void;
};

export function useSystemCheck(): SystemCheckState {
  const effects = useWizardEffects();
  const unmounted = useUnmountSignal();
  const log = useLogger(ScreenId.SystemCheck);
  const [checks, setChecks] = useState<CheckResult[]>([]);
  const [running, setRunning] = useState(true);

  const runChecks = useCallback(
    function runChecks() {
      effects
        .checkSystem()
        .catch((err): CheckResult[] => {
          log(failed('Run system checks', err));
          return [{ name: 'System check', found: false }];
        })
        .then(function applyResults(results) {
          if (unmounted.aborted) return;
          setChecks(results);
          setRunning(false);
        });
    },
    [effects, unmounted, log],
  );

  useEffect(
    function runInitialChecks() {
      runChecks();
    },
    [runChecks],
  );

  function retry() {
    setRunning(true);
    setChecks([]);
    runChecks();
  }

  const allPassed = checks.length > 0 && checks.every((c) => c.found);
  const hasFailed = checks.length > 0 && checks.some((c) => !c.found);

  return { checks, running, allPassed, hasFailed, retry };
}
