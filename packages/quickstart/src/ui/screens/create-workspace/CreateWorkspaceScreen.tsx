import { Box, Text } from 'ink';
import { Spinner } from '@inkjs/ui';
import { track } from '@spotify-confidence/core';
import { Colors, Icons } from '../../styles.js';
import { MainLayout } from '../../components/MainLayout.js';
import { PromptPanel } from '../../components/PromptPanel.js';
import { TaskList } from '../../components/TaskList.js';
import { useAutoAdvance } from '../../hooks/useAutoAdvance.js';
import { useLogger } from '../../hooks/useLog.js';
import { useQuit } from '../../hooks/useQuit.js';
import { useWizardTasks } from '../../hooks/useWizardTasks.js';
import { ScreenId } from '../../lib/session.js';
import { EXISTING_OPTIONS, FAIL_OPTIONS, REGION_OPTIONS, VERIFY_OPTIONS } from './actions.js';
import { workspaceCreated } from './log-messages.js';
import * as te from './telemetry-events.js';
import { useCreateWorkspace } from './useCreateWorkspace.js';

export function CreateWorkspaceScreen() {
  const log = useLogger(ScreenId.CreateWorkspace);
  const quit = useQuit();
  const flow = useCreateWorkspace();
  const { phase, created, prompt, problem } = flow;

  useAutoAdvance({
    screen: ScreenId.CreateWorkspace,
    when: phase === 'ready',
    delay: 2000,
    onAdvance() {
      log(workspaceCreated(created?.loginId ?? ''));
      track(te.workspaceCompleted());
    },
  });

  const tasks = useWizardTasks(
    ScreenId.Authenticate,
    phase === 'ready' ? 'done' : phase === 'failed' ? 'error' : 'active',
  );

  function onQuit() {
    track(te.workspaceQuit());
    quit(1);
  }

  const main = (
    <Box flexDirection="column">
      <Box marginBottom={1}>
        <Text color={Colors.primary} bold>
          Create your workspace
        </Text>
      </Box>
      <Box marginBottom={1}>
        <Text color={Colors.muted}>
          A workspace holds your team's flags and experiments. You'll be its admin.
        </Text>
      </Box>

      {problem && phase !== 'failed' && (
        <Box marginBottom={1}>
          <Text color={Colors.warning}>{problem}</Text>
        </Box>
      )}

      {phase === 'loading' && <Spinner label="Checking your sign-up..." />}
      {phase === 'creating' && <Spinner label="Creating your workspace..." />}
      {phase === 'connecting' && (
        <Box flexDirection="column">
          <Spinner label="Logging in to your new workspace..." />
          {prompt && (
            <Box marginTop={1} flexDirection="column">
              <Text>
                Open this link, pick {created?.displayName ?? 'your new workspace'} and check the
                code before approving:
              </Text>
              <Text color={Colors.primary}>{prompt.verificationUriComplete}</Text>
              <Text bold>Code: {prompt.userCode}</Text>
            </Box>
          )}
        </Box>
      )}

      {phase === 'ready' && (
        <Box flexDirection="column">
          <Box gap={1}>
            <Text color={Colors.success}>{Icons.check}</Text>
            <Text>
              {created
                ? `Workspace ${created.displayName} (${created.loginId}) is ready`
                : `Signed in to ${flow.existing}`}
            </Text>
          </Box>
          <Box marginTop={1}>
            <Text color={Colors.success}>Continuing...</Text>
          </Box>
        </Box>
      )}

      {phase === 'failed' && <Text color={Colors.error}>{problem}</Text>}
    </Box>
  );

  return <MainLayout main={main} aside={<TaskList tasks={tasks} />} prompt={renderPrompt()} />;

  function renderPrompt() {
    switch (phase) {
      case 'display-name':
        return (
          <PromptPanel
            key={phase}
            mode="input"
            status="Workspace name (usually your company name):"
            onSubmit={flow.submitDisplayName}
          />
        );
      case 'website':
        return (
          <PromptPanel
            key={phase}
            mode="input"
            status="Your company's website (optional, helps Confidence learn your product):"
            placeholder="example.com"
            defaultValue={flow.suggestedWebsite}
            onSubmit={flow.submitWebsite}
          />
        );
      case 'region':
        return (
          <PromptPanel
            key={phase}
            mode="select"
            status="Where should your data be stored? This can't be changed later."
            options={REGION_OPTIONS}
            onSelect={flow.submitRegion}
          />
        );
      case 'existing':
        return (
          <PromptPanel
            key={phase}
            mode="select"
            status={`You're already in ${flow.existing}. Sign in to it instead of creating a new workspace?`}
            options={EXISTING_OPTIONS}
            onSelect={(value) => (value === 'sign-in' ? flow.signInToExisting() : flow.createNew())}
          />
        );
      case 'verify-email':
        return (
          <PromptPanel
            key={phase}
            mode="select"
            status="Verify your email, then continue."
            options={VERIFY_OPTIONS}
            onSelect={(value) => (value === 'verified' ? flow.checkVerified() : onQuit())}
          />
        );
      case 'failed':
        return (
          <PromptPanel
            key={phase}
            mode="select"
            status="Workspace setup failed."
            options={FAIL_OPTIONS}
            onSelect={(value) => (value === 'retry' ? flow.retry() : onQuit())}
          />
        );
      case 'connecting':
        return (
          <PromptPanel
            key={phase}
            mode="info"
            status="Approve the sign-in in your browser..."
            onCancel={flow.cancelConnect}
          />
        );
      case 'loading':
      case 'creating':
      case 'ready':
        return null;
      default: {
        const _exhaustive: never = phase satisfies never;
        throw new Error(`Unhandled phase: ${_exhaustive}`);
      }
    }
  }
}
