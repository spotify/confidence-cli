import { Box, Text } from 'ink';
import { PASTE_CALLBACK_HINT } from '@spotify-confidence/core';
import { Colors } from '../styles.js';

/** OSC 8 hyperlink: clickable in most terminals, and survives Ink wrapping the long URL. */
function hyperlink(url: string, label: string): string {
  return `\u001b]8;;${url}\u0007${label}\u001b]8;;\u0007`;
}

type PasteCallbackHelpProps = {
  authUrl: string | null;
  error: string | null;
};

export function PasteCallbackHelp({ authUrl, error }: PasteCallbackHelpProps) {
  if (!authUrl) return null;
  return (
    <Box flexDirection="column" marginTop={1}>
      <Text>
        Browser didn't open?{' '}
        <Text color={Colors.accent} underline>
          {hyperlink(authUrl, 'Open the sign-in page')}
        </Text>{' '}
        or copy this URL:
      </Text>
      <Text color={Colors.muted}>{authUrl}</Text>
      <Box marginTop={1}>
        <Text color={Colors.muted}>{PASTE_CALLBACK_HINT}</Text>
      </Box>
      {error && (
        <Box marginTop={1}>
          <Text color={Colors.error}>{error}</Text>
        </Box>
      )}
    </Box>
  );
}
