import { Box, Static, Text } from 'ink';
import { useSession } from '../store.js';
import { Colors } from '../styles.js';
import type { DebugEntry } from '../lib/session.js';
import { SCREEN_LABELS } from '../lib/wizard-steps.js';

function DebugEntryLine({ entry }: { entry: DebugEntry }) {
  return (
    <Box flexDirection="column">
      <Text color={Colors.muted} dimColor>
        {'  '}── {SCREEN_LABELS[entry.screen]} ──
      </Text>
      <Text color={Colors.muted} dimColor>
        {'    '}Input: {entry.input}
      </Text>
      <Text color={Colors.muted} dimColor>
        {'    '}Output: {entry.output}
      </Text>
    </Box>
  );
}

export function DebugLog() {
  const { debug, debugLog } = useSession();

  if (!debug) return null;

  return (
    <Static items={debugLog}>
      {(entry, index) => <DebugEntryLine key={index} entry={entry} />}
    </Static>
  );
}
