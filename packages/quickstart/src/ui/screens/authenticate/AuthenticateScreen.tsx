import { Box, Text } from 'ink';
import { Spinner } from '@inkjs/ui';
import { Colors, Icons } from '../../styles.js';
import { MainLayout } from '../../components/MainLayout.js';
import { TaskList } from '../../components/TaskList.js';
import { track } from '@spotify-confidence/core';
import { useAutoAdvance } from '../../hooks/useAutoAdvance.js';
import { useLogger } from '../../hooks/useLog.js';
import { useQuit } from '../../hooks/useQuit.js';
import { useWizardTasks } from '../../hooks/useWizardTasks.js';
import { useAuthFlow } from './useAuthFlow.js';
import { authCompleted } from './log-messages.js';
import * as te from './telemetry-events.js';
import { BottomPrompt } from './components/index.js';
import { AUTH_COPY, authenticatedAs } from '../../lib/auth-copy.js';
import { ScreenId } from '../../lib/session.js';

export function AuthenticateScreen() {
  const log = useLogger(ScreenId.Authenticate);
  const quit = useQuit();
  const {
    phase,
    prompt,
    notice,
    error,
    workspace,
    region,
    mode: authMode,
    startAuth,
    cancelAuth,
    confirmExisting,
    resetToChoose,
  } = useAuthFlow();
  const mode = authMode ?? 'login';
  const copy = AUTH_COPY[mode];

  useAutoAdvance({
    screen: ScreenId.Authenticate,
    when: phase === 'authenticated',
    delay: 2000,
    event: mode === 'signup' ? 'createWorkspace' : 'next',
    onAdvance() {
      log(authCompleted(workspace, region, authMode));
      track(mode === 'signup' ? te.authIdentified() : te.authCompleted(mode));
    },
  });

  const tasks = useWizardTasks(
    ScreenId.Authenticate,
    phase === 'authenticated' ? 'done' : phase === 'failed' ? 'error' : 'active',
  );

  const main = (
    <Box flexDirection="column">
      <Box marginBottom={1}>
        <Text color={Colors.primary} bold>
          {copy.title}
        </Text>
      </Box>
      <Box marginBottom={1}>
        <Text color={Colors.muted}>{copy.intro}</Text>
      </Box>

      {notice && (
        <Box marginBottom={1}>
          <Text color={Colors.warning}>{notice}</Text>
        </Box>
      )}

      {phase === 'waiting-browser' && (
        <Box flexDirection="column">
          <Spinner label={copy.spinner} />
          {prompt && (
            <Box marginTop={1} flexDirection="column">
              <Text>{copy.waiting}</Text>
              <Text color={Colors.primary}>{prompt.verificationUriComplete}</Text>
              <Text bold>Code: {prompt.userCode}</Text>
            </Box>
          )}
        </Box>
      )}

      {phase === 'authenticated' && (
        <Box flexDirection="column">
          <Box gap={1}>
            <Text color={Colors.success}>{Icons.check}</Text>
            <Text>{mode === 'signup' ? copy.signedUp : authenticatedAs(workspace)}</Text>
          </Box>
          <Box marginTop={1}>
            <Text color={Colors.success}>Continuing...</Text>
          </Box>
        </Box>
      )}

      {phase === 'failed' && (
        <Box flexDirection="column">
          <Text color={Colors.error}>{error ?? 'Authentication failed.'} Please try again.</Text>
        </Box>
      )}
    </Box>
  );

  return (
    <MainLayout
      main={main}
      aside={<TaskList tasks={tasks} />}
      prompt={
        <BottomPrompt
          phase={phase}
          workspace={workspace}
          onUseExisting={() => {
            track(te.authExistingConfirmed());
            confirmExisting();
          }}
          onStart={(nextMode) => {
            track(te.authBrowserStarted(nextMode));
            void startAuth(nextMode);
          }}
          onRetry={() => {
            track(te.authRetried());
            resetToChoose();
          }}
          onQuit={() => {
            track(te.authQuit());
            quit(1);
          }}
          onCancelBrowser={() => {
            track(te.authCancelled(mode));
            cancelAuth();
          }}
        />
      }
    />
  );
}
