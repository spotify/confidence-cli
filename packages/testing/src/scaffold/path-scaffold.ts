import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stubEnv } from '../mocks/index.js';

/**
 * Sets `PATH` to a temp dir holding no-op executables named `commands`, so code that
 * checks whether a CLI is installed sees exactly these. Pass none for an empty PATH.
 */
export function stubPathCommands(...commands: string[]) {
  const dir = mkdtempSync(join(tmpdir(), 'confidence-path-'));
  for (const command of commands) {
    const file = join(dir, command);
    writeFileSync(file, '#!/bin/sh\n');
    chmodSync(file, 0o755);
  }
  const pathStub = stubEnv('PATH', dir);

  return {
    [Symbol.dispose]() {
      pathStub[Symbol.dispose]();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
