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
import { $session } from '../../store.js';
import { useAuthFlow } from './useAuthFlow.js';
import { authCompleted } from './log-messages.js';
import * as te from './telemetry-events.js';
import { BottomPrompt } from './components/index.js';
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
    startAuth,
    cancelAuth,
    confirmExisting,
    resetToChoose,
  } = useAuthFlow();
  const isSignup = mode === 'signup';

  useAutoAdvance({
    screen: ScreenId.Authenticate,
    when: phase === 'authenticated',
    delay: 2000,
    event: isSignup ? 'createWorkspace' : 'next',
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
          {isSignup ? 'Create your Confidence account' : 'Log in to Confidence'}
        </Text>
      </Box>
      <Box marginBottom={1}>
        <Text color={Colors.muted}>
          {isSignup
            ? 'Create an account so the wizard can create flags and set up your project.'
            : 'Log in so the wizard can create flags and set up your project.'}
        </Text>
      </Box>

      {notice && (
        <Box marginBottom={1}>
          <Text color={Colors.warning}>{notice}</Text>
        </Box>
      )}

      {phase === 'checking' && <Spinner label="Verifying selected account..." />}

      {phase === 'waiting-browser' && (
        <Box flexDirection="column">
          <Spinner
            label={isSignup ? 'Waiting for browser sign-up...' : 'Waiting for browser login...'}
          />
          <Box marginTop={1}>
            <Text color={Colors.muted}>
              {isSignup
                ? "Finish creating your account in your browser. This will update when you're done."
                : "Finish logging in through your browser. This will update when you're done."}
            </Text>
          </Box>
        </Box>
      )}

      {phase === 'authenticated' && (
        <Box flexDirection="column">
          <Box gap={1}>
            <Text color={Colors.success}>{Icons.check}</Text>
            <Text>
              {isSignup
                ? 'Signed up. Next, set up your workspace.'
                : `Authenticated${workspace ? ` as ${workspace}` : ''}`}
            </Text>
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
