import { mkdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { isWindows } from '@spotify-confidence/shared-kernel';
import { CLAUDE_SCRIPT } from './claude.js';
import { CURSOR_SCRIPT } from './cursor.js';
import { CODEX_SCRIPT } from './codex.js';
import { GROK_SCRIPT } from './grok.js';
import { writeMockBinary, writeMockOpenStub } from './fs.js';

export { CHAT_PROMPT_FILE, ONBOARDING_INVOCATION_FILE } from './files.js';

const MOCK_SCRIPTS = {
  claude: CLAUDE_SCRIPT,
  cursor: CURSOR_SCRIPT,
  codex: CODEX_SCRIPT,
  grok: GROK_SCRIPT,
} as const;

export type MockIdeCommand = keyof typeof MOCK_SCRIPTS;

const MOCK_IDE_COMMANDS = Object.keys(MOCK_SCRIPTS) as MockIdeCommand[];

/** Link individual tools, never their directories, which may also contain real agents. */
export function createMockBinDir(
  dir: string,
  commands: readonly MockIdeCommand[] = MOCK_IDE_COMMANDS,
  systemCommands: readonly ('node' | 'git')[] = ['node', 'git'],
): string {
  const binDir = join(dir, 'bin');
  mkdirSync(binDir, { recursive: true });

  // Keep the scripts' /usr/bin/env bun shebang even when Bun's path contains spaces.
  if (!isWindows) symlinkSync(process.execPath, join(binDir, 'bun'));
  for (const command of systemCommands) {
    // A version-manager shim may need bash and other tools absent from the isolated PATH.
    const binary =
      command === 'node'
        ? Bun.spawnSync(['node', '-p', 'process.execPath']).stdout.toString().trim()
        : Bun.which(command);
    if (!binary) throw new Error(`e2e tests need ${command} on PATH`);
    symlinkSync(binary, join(binDir, isWindows ? `${command}.exe` : command));
  }

  for (const command of commands) writeMockBinary(binDir, command, MOCK_SCRIPTS[command]);

  writeMockOpenStub(binDir);

  return binDir;
}
