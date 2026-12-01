import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { CLAUDE_SCRIPT } from './claude.js';
import { CURSOR_SCRIPT } from './cursor.js';
import { CODEX_SCRIPT } from './codex.js';
import { GROK_SCRIPT } from './grok.js';
import { writeMockBinary, writeMockOpenStub } from './fs.js';

export { CHAT_PROMPT_FILE, ONBOARDING_INVOCATION_FILE } from './files.js';

/**
 * Creates a directory of executable mock IDE binaries (`claude`, `cursor`,
 * `codex`, `grok`, `open`) that the wizard will find on `PATH` during e2e tests.
 *
 * Each binary is a self-contained Node.js script that simulates the real
 * CLI's interface just enough for the wizard's plugin installation and
 * onboarding flows to complete.
 *
 * @param dir - Parent directory in which to create the `bin/` subdirectory.
 * @param commands - The IDE commands to mock. @defaultValue all of them
 * @returns The absolute path to the created `bin/` directory.
 */
const MOCK_SCRIPTS = {
  claude: CLAUDE_SCRIPT,
  cursor: CURSOR_SCRIPT,
  codex: CODEX_SCRIPT,
  grok: GROK_SCRIPT,
} as const;

export type MockIdeCommand = keyof typeof MOCK_SCRIPTS;

export const MOCK_IDE_COMMANDS = Object.keys(MOCK_SCRIPTS) as MockIdeCommand[];

export function createMockBinDir(
  dir: string,
  commands: readonly MockIdeCommand[] = MOCK_IDE_COMMANDS,
): string {
  const binDir = join(dir, 'bin');
  mkdirSync(binDir, { recursive: true });

  for (const command of commands) writeMockBinary(binDir, command, MOCK_SCRIPTS[command]);

  writeMockOpenStub(binDir);

  return binDir;
}
