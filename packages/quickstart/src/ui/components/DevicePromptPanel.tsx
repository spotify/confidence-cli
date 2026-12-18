import { Box, Text } from 'ink';
import { Spinner } from '@inkjs/ui';
import type { DevicePrompt } from '../lib/effects/types.js';
import { Colors } from '../styles.js';

/** A spinner while a device sign-in waits, then the link and code to approve it with. */
export function DevicePromptPanel(props: {
  spinner: string;
  instructions: string;
  prompt: DevicePrompt | null;
}) {
  const { spinner, instructions, prompt } = props;
  return (
    <Box flexDirection="column">
      <Spinner label={spinner} />
      {prompt && (
        <Box marginTop={1} flexDirection="column">
          <Text>{instructions}</Text>
          <Text color={Colors.primary}>{prompt.verificationUriComplete}</Text>
          <Text bold>Code: {prompt.userCode}</Text>
        </Box>
      )}
    </Box>
  );
}
