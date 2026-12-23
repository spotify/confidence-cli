import { useCallback, useEffect, useState } from 'react';
import { needsNode, type CheckResult } from '@spotify-confidence/core';
import { useLogger } from '../../hooks/useLog.js';
import { useUnmountSignal } from '../../hooks/useUnmountSignal.js';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import { failed } from '../../lib/log-messages.js';
import { ScreenId } from '../../lib/session.js';
import { useSession } from '../../store.js';

export type SystemCheckOutcome = 'running' | 'passed' | 'optional-missing' | 'required-missing';

export type SystemCheckState = {
  checks: CheckResult[];
  outcome: SystemCheckOutcome;
  retry: () => void;
};

function outcomeOf(checks: CheckResult[], running: boolean): SystemCheckOutcome {
  if (running) return 'running';
  const missing = checks.filter((c) => !c.found);
  if (missing.some((c) => !c.optional)) return 'required-missing';
  return missing.length > 0 ? 'optional-missing' : 'passed';
}

export function useSystemCheck(): SystemCheckState {
  const effects = useWizardEffects();
  const { framework } = useSession();
  const unmounted = useUnmountSignal();
  const log = useLogger(ScreenId.SystemCheck);
  const [checks, setChecks] = useState<CheckResult[]>([]);
  const [running, setRunning] = useState(true);

  const runChecks = useCallback(
    function runChecks() {
      effects
        .checkSystem({ node: needsNode(framework) })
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
    [effects, framework, unmounted, log],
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

  return { checks, outcome: outcomeOf(checks, running), retry };
}
