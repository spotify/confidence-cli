import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isWindows } from '@spotify-confidence/shared-kernel';
import { stubEnv } from '../mocks/index.js';

/**
 * Sets `PATH` to a temp dir holding no-op executables named `commands`, so code that
 * checks whether a CLI is installed sees exactly these. Pass none for an empty PATH.
 */
export function stubPathCommands(...commands: string[]) {
  const dir = mkdtempSync(join(tmpdir(), 'confidence-path-'));
  for (const command of commands) {
    if (isWindows) {
      // How npm installs a CLI on Windows.
      writeFileSync(join(dir, `${command}.cmd`), '@echo off\r\n');
    } else {
      writeFileSync(join(dir, command), '#!/bin/sh\n', { mode: 0o755 });
    }
  }
  const pathStub = stubEnv('PATH', dir);

  return {
    [Symbol.dispose]() {
      pathStub[Symbol.dispose]();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
