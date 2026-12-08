import { Box, Text } from 'ink';
import { CALLBACK_ADDRESS, PASTE_CALLBACK_HINT } from '@spotify-confidence/core';
import { Colors } from '../styles.js';
import { PromptPanel } from './PromptPanel.js';
import type { BrowserLogin } from '../hooks/useBrowserLogin.js';

/** OSC 8 hyperlink: clickable in most terminals, and survives Ink wrapping the long URL. */
function hyperlink(url: string, label: string): string {
  return `\u001b]8;;${url}\u0007${label}\u001b]8;;\u0007`;
}

/** The sign-in link and how to finish when the browser can't reach this machine. */
export function PasteCallbackHelp({ login }: { login: BrowserLogin }) {
  if (!login.authUrl) return null;
  return (
    <Box flexDirection="column" marginTop={1}>
      <Text>
        Sign in here:{' '}
        <Text color={Colors.accent} underline>
          {hyperlink(login.authUrl, 'Open the sign-in page')}
        </Text>{' '}
        or copy this URL:
      </Text>
      <Text color={Colors.muted}>{login.authUrl}</Text>
      <Box marginTop={1}>
        <Text color={Colors.muted}>{PASTE_CALLBACK_HINT}</Text>
      </Box>
      {login.pasteError && (
        <Box marginTop={1}>
          <Text color={Colors.error}>{login.pasteError}</Text>
        </Box>
      )}
    </Box>
  );
}

/** Waits for the browser, and takes the pasted callback address meanwhile. */
export function PasteCallbackPrompt({
  login,
  status,
  onCancel,
}: {
  login: BrowserLogin;
  status: string;
  onCancel: () => void;
}) {
  return (
    <PromptPanel
      key={login.pasteAttempt}
      mode="input"
      status={status}
      placeholder={`Or paste the ${CALLBACK_ADDRESS} address here`}
      onSubmit={login.paste}
      onCancel={onCancel}
    />
  );
}
