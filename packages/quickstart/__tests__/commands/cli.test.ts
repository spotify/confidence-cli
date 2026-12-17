import { describe, it, expect } from 'bun:test';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const projectRoot = fileURLToPath(new URL('../../', import.meta.url));

describe('when opting out of telemetry from the CLI', () => {
  it.each<[string, string]>([
    ['help', '--no-telemetry'],
    ['--no-telemetry', 'help'],
  ])('accepts %j %j without an argument error', async (first: string, second: string) => {
    // Bun runs the TypeScript entry point directly, as `bun run try` does.
    const sut = await run('bun', ['bin/cli.ts', first, second], { cwd: projectRoot });

    expect(sut.stdout).toContain('Usage:');
    expect(sut.stderr).not.toContain('Unknown argument');
  });
});
