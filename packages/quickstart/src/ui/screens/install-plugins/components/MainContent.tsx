import { Box, Text } from 'ink';
import { Spinner } from '@inkjs/ui';
import type { IdeId } from '@spotify-confidence/shared-kernel';
import {
  conjoin,
  getIntegration,
  type IdeIntegration,
  PLUGIN_REPO_URL,
} from '@spotify-confidence/core';
import { Colors, Icons } from '../../../styles.js';
import type { PluginPhase } from '../usePluginInstall.js';

function fullFsAccessIdes(offered: IdeIntegration[]) {
  return conjoin(offered.filter((i) => i.onboardingNeedsFullFsAccess).map((i) => i.name));
}

type MainContentProps = {
  phase: PluginPhase;
  detected: IdeId[];
  error: string | null;
  offered: IdeIntegration[];
};

export function MainContent({ phase, detected, error, offered }: MainContentProps) {
  return (
    <Box flexDirection="column">
      <Box marginBottom={1}>
        <Text color={Colors.primary} bold>
          Select agent to set up
        </Text>
      </Box>
      <Box marginBottom={1}>
        <Text color={Colors.muted}>
          Your agent will get Confidence skills for flag management, warehouse setup, migrations,
          and onboarding — so it can help without searching the docs.
        </Text>
      </Box>

      {phase === 'choose-ide' && (
        <Box marginBottom={1}>
          <Text color={Colors.warning}>
            {Icons.diamond} {fullFsAccessIdes(offered)} require full file system access to run
            onboarding.
          </Text>
        </Box>
      )}

      {phase === 'detecting' && <Spinner label="Checking for Confidence AI plugins..." />}

      {phase === 'already-installed' && (
        <>
          <Text>Detected Confidence plugins for:</Text>
          {detected.map((d) => (
            <Box key={d} gap={1}>
              <Text color={Colors.success}>{Icons.check}</Text>
              <Text>{getIntegration(d).name}</Text>
            </Box>
          ))}
        </>
      )}

      {phase === 'installing' && <Spinner label="Installing Confidence plugin..." />}
      {phase === 'updating' && <Spinner label="Updating Confidence plugin..." />}

      {phase === 'done' && (
        <Box>
          <Text color={Colors.success}>Plugin set up successfully. Continuing...</Text>
        </Box>
      )}

      {phase === 'error' && (
        <Box flexDirection="column">
          <Text color={Colors.error}>Failed to install plugin: {error}</Text>
          <Box marginTop={1}>
            <Text color={Colors.muted}>
              You can install manually from: <Text color={Colors.primary}>{PLUGIN_REPO_URL}</Text>
            </Text>
          </Box>
        </Box>
      )}
    </Box>
  );
}
