import type { SpawnOptions } from 'node:child_process';
import { spawn } from '../exec/exec.js';

/**
 * Hands the terminal to an IDE agent. A missing CLI is reported instead of
 * crashing the process with an unhandled `error` event.
 */
export function spawnChat(command: string, args: string[], options: SpawnOptions): void {
  const child = spawn(command, args, { ...options, stdio: 'inherit', detached: false });

  child.on('error', function reportLaunchFailure(error: NodeJS.ErrnoException) {
    const reason =
      error.code === 'ENOENT' ? `the "${command}" command isn't on your PATH` : error.message;
    process.stderr.write(`Couldn't start ${command}: ${reason}.\n`);
    process.exitCode = 1;
  });
}
