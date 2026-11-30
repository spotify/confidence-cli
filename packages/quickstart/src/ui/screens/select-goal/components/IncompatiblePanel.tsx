import { Box, Text } from 'ink';
import { BROWSER_PLATFORMS, capitalize, conjoin, SDK_OPTIONS } from '@spotify-confidence/core';
import { Colors, Icons } from '../../../styles.js';
import { goalNames } from '../../../lib/goals.js';
import type { GoalSelection } from '../useGoalSelection.js';

const BROWSER_SDKS = conjoin(
  SDK_OPTIONS.filter((s) => BROWSER_PLATFORMS.has(s.id)).map((s) => s.label),
  'or',
);

type IncompatiblePanelProps = {
  goalSelection: GoalSelection;
};

export function IncompatiblePanel({ goalSelection }: IncompatiblePanelProps) {
  const { incompatible, framework } = goalSelection;
  const featureFlags = incompatible.map((g) => `--features ${g.feature}`).join(' ');

  return (
    <Box flexDirection="column">
      <Box marginBottom={1}>
        <Text color={Colors.error} bold>
          Incompatible feature selection
        </Text>
      </Box>
      <Box flexDirection="column" marginBottom={1}>
        <Text>
          {capitalize(goalNames(incompatible))} require a browser SDK ({BROWSER_SDKS}), but your
          project uses <Text bold>{framework ?? 'an unsupported SDK'}</Text>.
        </Text>
        <Box marginTop={1}>
          <Text color={Colors.muted}>
            {Icons.diamond} Re-run without <Text bold>{featureFlags}</Text>, or select a browser SDK
            on the welcome screen.
          </Text>
        </Box>
      </Box>
    </Box>
  );
}
