import type { ReactNode } from 'react';
import { Box } from 'ink';
import type { ScreenId } from '@spotify-confidence/core';
import { useSession } from '../store.js';
import { DebugLog } from './DebugLog.js';
import { TitleBar } from './TitleBar.js';
import { useTerminalSize } from '../hooks/useTerminalSize.js';

type ScreenContainerProps = {
  screens: Record<ScreenId, { element: ReactNode; label: string }>;
};

export function ScreenContainer({ screens }: ScreenContainerProps) {
  const session = useSession();
  const { rows } = useTerminalSize();

  return (
    <>
      <DebugLog labelFor={(screen) => screens[screen].label} />

      <Box flexDirection="column" height={rows}>
        <TitleBar />
        <Box flexDirection="column" flexGrow={1} paddingX={1} paddingY={1}>
          {screens[session.currentScreen].element}
        </Box>
      </Box>
    </>
  );
}
