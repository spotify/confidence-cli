import type { ReactNode } from 'react';
import { Box } from 'ink';
import { useSession } from '../store.js';
import { DebugLog } from './DebugLog.js';
import { TitleBar, type TitleBarProps } from './TitleBar.js';
import { useTerminalSize } from '../hooks/useTerminalSize.js';
import type { ScreenId } from '../lib/session.js';

type ScreenContainerProps = {
  screens: Record<ScreenId, { element: ReactNode }>;
  titleBar: TitleBarProps;
};

export function ScreenContainer({ screens, titleBar }: ScreenContainerProps) {
  const session = useSession();
  const { rows } = useTerminalSize();

  return (
    <>
      <DebugLog />

      <Box flexDirection="column" height={rows}>
        <TitleBar {...titleBar} />
        <Box flexDirection="column" flexGrow={1} paddingX={1} paddingY={1}>
          {screens[session.currentScreen].element}
        </Box>
      </Box>
    </>
  );
}
