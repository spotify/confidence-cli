import { useCallback } from 'react';
import { Box, Text } from 'ink';
import { Spinner } from '@inkjs/ui';
import { Colors, Icons } from '../../styles.js';
import { PromptPanel } from '../../components/PromptPanel.js';
import { MainLayout } from '../../components/MainLayout.js';
import { TaskList } from '../../components/TaskList.js';
import { track } from '@spotify-confidence/core';
import { useLogger } from '../../hooks/useLog.js';
import { useQuit } from '../../hooks/useQuit.js';
import { useAutoAdvance } from '../../hooks/useAutoAdvance.js';
import { useNavigation } from '../../hooks/useNavigation.js';
import { useWizardTasks } from '../../hooks/useWizardTasks.js';
import { useSystemCheck } from './useSystemCheck.js';
import { systemCheckContinued, systemCheckPassed, systemCheckQuit } from './log-messages.js';
import * as te from './telemetry-events.js';
import { FAIL_OPTIONS, WARN_OPTIONS, type WarnAction } from './actions.js';
import { ScreenId } from '../../lib/session.js';

export function SystemCheckScreen() {
  const log = useLogger(ScreenId.SystemCheck);
  const quit = useQuit();
  const nav = useNavigation(ScreenId.SystemCheck);
  const { checks, running, allPassed, hasFailed, hasWarnings, retry } = useSystemCheck();

  const formatChecksOutput = useCallback(
    function formatChecksOutput(): string {
      return checks
        .map(
          (c) =>
            `${c.name} ${c.found ? Icons.check : Icons.cross}${c.version ? ' ' + c.version : ''}`,
        )
        .join(', ');
    },
    [checks],
  );

  useAutoAdvance({
    screen: ScreenId.SystemCheck,
    when: allPassed && !running,
    delay: 1500,
    onAdvance() {
      log(systemCheckPassed(formatChecksOutput()));
      track(te.systemCheckPassed());
    },
  });

  function handleAction(value: WarnAction) {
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

  const tasks = useWizardTasks(
    ScreenId.SystemCheck,
    running ? 'active' : hasFailed ? 'error' : allPassed ? 'done' : 'active',
  );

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
      {running && (
        <Box marginBottom={1}>
          <Spinner label="Checking required tools..." />
        </Box>
      )}
      {checks.map((check) => {
        const color = check.found ? Colors.success : check.optional ? Colors.warning : Colors.error;
        return (
          <Box key={check.name} flexDirection="column">
            <Box gap={1}>
              <Text color={color}>{check.found ? Icons.check : Icons.cross}</Text>
              <Text>{check.name}</Text>
              {check.version && <Text color={Colors.muted}>{check.version}</Text>}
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
      {allPassed && (
        <Box marginTop={1}>
          <Text color={Colors.success}>All checks passed. Continuing...</Text>
        </Box>
      )}
      {hasWarnings && (
        <Box marginTop={1}>
          <Text color={Colors.warning}>
            Some optional tools are missing. You can continue without them.
          </Text>
        </Box>
      )}
      {hasFailed && (
        <Box marginTop={1}>
          <Text color={Colors.error}>Some required tools are missing. Install them and retry.</Text>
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
        <>
          {hasFailed && (
            <PromptPanel
              mode="select"
              status="Required tools are missing."
              options={FAIL_OPTIONS}
              onSelect={handleAction}
            />
          )}
          {hasWarnings && (
            <PromptPanel
              mode="select"
              status="Optional tools are missing."
              options={WARN_OPTIONS}
              onSelect={handleAction}
            />
          )}
          {running && <PromptPanel mode="info" status="Running system checks..." />}
        </>
      }
    />
  );
}
