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
import { useWizardTasks } from '../../hooks/useWizardTasks.js';
import { useSystemCheck } from './useSystemCheck.js';
import { systemCheckPassed, systemCheckQuit } from './log-messages.js';
import * as te from './telemetry-events.js';
import { FAIL_OPTIONS } from './actions.js';
import { ScreenId } from '../../lib/session.js';

export function SystemCheckScreen() {
  const log = useLogger(ScreenId.SystemCheck);
  const quit = useQuit();
  const { checks, running, allPassed, hasFailed, retry } = useSystemCheck();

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

  const tasks = useWizardTasks(
    ScreenId.SystemCheck,
    running ? 'active' : allPassed ? 'done' : 'error',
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
      {checks.map((check) => (
        <Box key={check.name} gap={1}>
          <Text color={check.found ? Colors.success : Colors.error}>
            {check.found ? Icons.check : Icons.cross}
          </Text>
          <Text>{check.name}</Text>
          {check.version && <Text color={Colors.muted}>{check.version}</Text>}
        </Box>
      ))}
      {allPassed && (
        <Box marginTop={1}>
          <Text color={Colors.success}>All checks passed. Continuing...</Text>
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
              onSelect={(value) => {
                if (value === 'retry') {
                  track(te.systemCheckRetried());
                  retry();
                } else {
                  track(te.systemCheckQuit());
                  log(systemCheckQuit(formatChecksOutput()));
                  quit(1);
                }
              }}
            />
          )}
          {running && <PromptPanel mode="info" status="Running system checks..." />}
        </>
      }
    />
  );
}
