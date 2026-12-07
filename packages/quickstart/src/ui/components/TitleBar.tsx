import { Box, Text } from 'ink';
import { Colors } from '../styles.js';
import { useTerminalSize } from '../hooks/useTerminalSize.js';
import { useIsNarrow } from '../hooks/useIsNarrow.js';

export type TitleBarProps = {
  title: string;
  /** Right-aligned; hidden on narrow terminals. */
  url: string;
};

export function TitleBar({ title, url }: TitleBarProps) {
  const { columns } = useTerminalSize();
  const narrow = useIsNarrow();

  const left = ` ${title}`;
  const right = url + ' ';
  const showUrl = !narrow;
  const fill = showUrl
    ? ' '.repeat(columns - left.length - right.length)
    : ' '.repeat(Math.max(0, columns - left.length));

  return (
    <Box>
      <Text backgroundColor={Colors.primary} color="#FFFFFF" bold>
        {left + fill + (showUrl ? right : '')}
      </Text>
    </Box>
  );
}
