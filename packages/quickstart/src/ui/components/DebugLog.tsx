import { Box, Static, Text } from 'ink';
import type { DebugEntry, ScreenId } from '@spotify-confidence/core';
import { useSession } from '../store.js';
import { Colors } from '../styles.js';

type ScreenLabel = (screen: ScreenId) => string;

function DebugEntryLine({ entry, labelFor }: { entry: DebugEntry; labelFor: ScreenLabel }) {
  return (
    <Box flexDirection="column">
      <Text color={Colors.muted} dimColor>
        {'  '}── {labelFor(entry.screen)} ──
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

export function DebugLog({ labelFor }: { labelFor: ScreenLabel }) {
  const { debug, debugLog } = useSession();

  if (!debug) return null;

  return (
    <Static items={debugLog}>
      {(entry, index) => <DebugEntryLine key={index} entry={entry} labelFor={labelFor} />}
    </Static>
  );
}
