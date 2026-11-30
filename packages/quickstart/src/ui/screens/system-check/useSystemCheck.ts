import { useCallback, useEffect, useState } from 'react';
import { runAllChecks, type CheckResult } from '@spotify-confidence/core';
import { useSession, store } from '../../store.js';
import { useInitialSystemCheck } from './useInitialSystemCheck.js';

export type SystemCheckState = {
  checks: CheckResult[];
  running: boolean;
  allPassed: boolean;
  hasFailed: boolean;
  retry: () => void;
};

export function useSystemCheck(): SystemCheckState {
  const session = useSession();
  const initial = useInitialSystemCheck();
  const [checks, setChecks] = useState<CheckResult[]>(initial.checks);
  const [running, setRunning] = useState(initial.running);

  const applyResults = useCallback(function applyResults(results: CheckResult[]) {
    setChecks(results);
    for (const c of results) store.setSystemCheck(c.name, c);
    setRunning(false);
  }, []);

  const runChecks = useCallback(
    function runChecks() {
      runAllChecks()
        .catch((): CheckResult[] => [{ name: 'System check', found: false }])
        .then(applyResults);
    },
    [applyResults],
  );

  useEffect(
    function runInitialChecks() {
      if (session.dryRun) return;
      runChecks();
    },
    [session.dryRun, runChecks],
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
