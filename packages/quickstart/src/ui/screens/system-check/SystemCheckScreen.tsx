import { useCallback } from 'react';
import { Box, Text } from 'ink';
import { Spinner } from '@inkjs/ui';
import { Colors, Icons } from '../../styles.js';
import { PromptPanel, type PromptOption } from '../../components/PromptPanel.js';
import { MainLayout } from '../../components/MainLayout.js';
import { TaskList } from '../../components/TaskList.js';
import { track, type CheckResult } from '@spotify-confidence/core';
import { useLogger } from '../../hooks/useLog.js';
import { useQuit } from '../../hooks/useQuit.js';
import { useAutoAdvance } from '../../hooks/useAutoAdvance.js';
import { useNavigation } from '../../hooks/useNavigation.js';
import { useWizardTasks } from '../../hooks/useWizardTasks.js';
import { useSystemCheck, type SystemCheckOutcome } from './useSystemCheck.js';
import { systemCheckContinued, systemCheckPassed, systemCheckQuit } from './log-messages.js';
import * as te from './telemetry-events.js';
import { CONTINUE_RETRY_OR_QUIT, RETRY_OR_QUIT, type SystemCheckAction } from './actions.js';
import { ScreenId } from '../../lib/session.js';
import type { TaskItem } from '../../lib/wizard-steps.js';

type OutcomeView = {
  task: TaskItem['status'];
  summary?: { color: string; text: string };
  options?: PromptOption<SystemCheckAction>[];
};

const OUTCOMES = {
  running: { task: 'active' },
  passed: {
    task: 'done',
    summary: { color: Colors.success, text: 'All checks passed. Continuing...' },
  },
  'optional-missing': {
    task: 'active',
    summary: {
      color: Colors.warning,
      text: 'Some optional tools are missing. You can continue without them.',
    },
    options: CONTINUE_RETRY_OR_QUIT,
  },
  'required-missing': {
    task: 'error',
    summary: {
      color: Colors.error,
      text: 'Some required tools are missing. Install them and retry.',
    },
    options: RETRY_OR_QUIT,
  },
} satisfies Record<SystemCheckOutcome, OutcomeView>;

function checkIcon(check: CheckResult): string {
  return check.found ? Icons.check : Icons.cross;
}

export function SystemCheckScreen() {
  const log = useLogger(ScreenId.SystemCheck);
  const quit = useQuit();
  const nav = useNavigation(ScreenId.SystemCheck);
  const { checks, outcome, retry } = useSystemCheck();

  const formatChecksOutput = useCallback(
    function formatChecksOutput(): string {
      return checks
        .map((c) => `${c.name} ${checkIcon(c)}${c.found && c.version ? ' ' + c.version : ''}`)
        .join(', ');
    },
    [checks],
  );

  useAutoAdvance({
    screen: ScreenId.SystemCheck,
    when: outcome === 'passed',
    delay: 1500,
    onAdvance() {
      log(systemCheckPassed(formatChecksOutput()));
      track(te.systemCheckPassed());
    },
  });

  function handleAction(value: SystemCheckAction) {
    switch (value) {
      case 'continue':
        track(te.systemCheckContinuedWithWarnings());
        log(systemCheckContinued(formatChecksOutput()));
        nav.to('next');
        return;
      case 'retry':
        track(te.systemCheckRetried());
        retry();
        return;
      case 'quit':
        track(te.systemCheckQuit());
        log(systemCheckQuit(formatChecksOutput()));
        quit(1);
        return;
      default:
        value satisfies never;
    }
  }

  const { task, summary, options }: OutcomeView = OUTCOMES[outcome];
  const tasks = useWizardTasks(ScreenId.SystemCheck, task);

  const main = (
    <Box flexDirection="column">
      <Box marginBottom={1}>
        <Text color={Colors.primary} bold>
          System Check
        </Text>
      </Box>
      <Box marginBottom={1}>
        <Text color={Colors.muted}>Checking that your system has everything we need.</Text>
      </Box>
      {outcome === 'running' && (
        <Box marginBottom={1}>
          <Spinner label="Checking tools..." />
        </Box>
      )}
      {checks.map((check) => {
        const color = check.found ? Colors.success : check.optional ? Colors.warning : Colors.error;
        return (
          <Box key={check.name} flexDirection="column">
            <Box gap={1}>
              <Text color={color}>{checkIcon(check)}</Text>
              <Text>{check.name}</Text>
              {check.found && check.version && <Text color={Colors.muted}>{check.version}</Text>}
              {!check.found && check.optional && <Text color={Colors.muted}>(optional)</Text>}
            </Box>
            {!check.found && check.purpose && (
              <Box marginLeft={2}>
                <Text color={Colors.muted}>{check.purpose}</Text>
              </Box>
            )}
            {!check.found && check.installHint && (
              <Box marginLeft={2} gap={1}>
                <Text color={Colors.muted}>To install it, run:</Text>
                <Text>{check.installHint}</Text>
              </Box>
            )}
          </Box>
        );
      })}
      {summary && (
        <Box marginTop={1}>
          <Text color={summary.color}>{summary.text}</Text>
        </Box>
      )}
    </Box>
  );

  const aside = <TaskList tasks={tasks} />;

  return (
    <MainLayout
      main={main}
      aside={aside}
      prompt={
        options && summary ? (
          <PromptPanel
            mode="select"
            status={summary.text}
            options={options}
            onSelect={handleAction}
          />
        ) : (
          outcome === 'running' && <PromptPanel mode="info" status="Running system checks..." />
        )
      }
    />
  );
}
