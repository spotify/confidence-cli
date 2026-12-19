import { homedir } from 'node:os';
import { isWindows } from '@spotify-confidence/shared-kernel';

/**
 * The user's home directory, read from the environment on every call, as Node's
 * `os.homedir()` documents: `HOME` on POSIX, `USERPROFILE` on Windows.
 * Bun's `os.homedir()` keeps the value it saw at startup, so a changed `HOME`
 * (tests, `isolateHome`) would otherwise be ignored.
 */
export function homeDir(): string {
  return (isWindows ? process.env.USERPROFILE : process.env.HOME) || homedir();
}
