import { Box, Text } from 'ink';
import { Colors, Icons } from '../../../styles.js';

export function LeftPanel() {
  return (
    <Box flexDirection="column">
      <Box marginBottom={1}>
        <Text color={Colors.primary} bold>
          Select the features you'd like to set up
        </Text>
      </Box>

      <Box flexDirection="column" marginBottom={1}>
        <Text color={Colors.muted}>
          Pick any of the Confidence features below to integrate with your project.
        </Text>
        <Box marginTop={1}>
          <Text color={Colors.warning}>
            {Icons.diamond} Event tracking works best with Confidence Cloud or an existing warehouse
            setup.
          </Text>
        </Box>
      </Box>
    </Box>
  );
}
