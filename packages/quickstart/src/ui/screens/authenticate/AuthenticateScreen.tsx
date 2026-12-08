import { Box, Text } from 'ink';
import { Spinner } from '@inkjs/ui';
import { Colors, Icons } from '../../styles.js';
import { MainLayout } from '../../components/MainLayout.js';
import { TaskList } from '../../components/TaskList.js';
import { PasteCallbackHelp } from '../../components/PasteCallbackHelp.js';
import { track } from '@spotify-confidence/core';
import { useAutoAdvance } from '../../hooks/useAutoAdvance.js';
import { useLogger } from '../../hooks/useLog.js';
import { useQuit } from '../../hooks/useQuit.js';
import { useWizardTasks } from '../../hooks/useWizardTasks.js';
import { $session } from '../../store.js';
import { useAuthFlow } from './useAuthFlow.js';
import { authCompleted } from './log-messages.js';
import * as te from './telemetry-events.js';
import { BottomPrompt } from './components/index.js';
import { AUTH_COPY } from '../../lib/auth-copy.js';
import { ScreenId } from '../../lib/session.js';

export function AuthenticateScreen() {
  const log = useLogger(ScreenId.Authenticate);
  const quit = useQuit();
  const {
    phase,
    error,
    notice,
    workspace,
    mode,
    paste,
    startAuth,
    cancelAuth,
    confirmExisting,
    resetToChoose,
  } = useAuthFlow();
  const copy = AUTH_COPY[mode];

  useAutoAdvance({
    screen: ScreenId.Authenticate,
    when: phase === 'authenticated',
    delay: 2000,
    event: mode === 'signup' ? 'createWorkspace' : 'next',
    onAdvance() {
      const auth = $session.get().authState;
      log(authCompleted(workspace, auth.region));
      track(te.authCompleted(mode));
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

      {phase === 'checking' && <Spinner label="Verifying selected account..." />}

      {phase === 'waiting-browser' && (
        <Box flexDirection="column">
          <Spinner label={copy.spinner} />
          <Box marginTop={1}>
            <Text color={Colors.muted}>{copy.waiting}</Text>
          </Box>
          <PasteCallbackHelp authUrl={paste.authUrl} error={paste.error} />
        </Box>
      )}

      {phase === 'authenticated' && (
        <Box flexDirection="column">
          <Box gap={1}>
            <Text color={Colors.success}>{Icons.check}</Text>
            <Text>{copy.done(workspace)}</Text>
          </Box>
          <Box marginTop={1}>
            <Text color={Colors.success}>Continuing...</Text>
          </Box>
        </Box>
      )}

      {phase === 'failed' && (
        <Box flexDirection="column">
          <Text color={Colors.error}>Authentication failed: {error}</Text>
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
          pasteAttempt={paste.attempt}
          onPaste={paste.submit}
          onUseExisting={() => {
            track(te.authExistingConfirmed());
            confirmExisting();
          }}
          onStart={(nextMode) => {
            track(te.authBrowserStarted(nextMode));
            startAuth(nextMode);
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
