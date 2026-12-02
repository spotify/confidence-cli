import { useCallback } from 'react';
import { useApp } from 'ink';

/**
 * Unmounts the app and lets the process end on its own, so in-flight work
 * such as telemetry requests can finish, instead of calling process.exit.
 */
export function useQuit(): (exitCode?: number) => void {
  const { exit } = useApp();
  return useCallback(
    function quit(exitCode = 0) {
      process.exitCode = exitCode;
      exit();
    },
    [exit],
  );
}
