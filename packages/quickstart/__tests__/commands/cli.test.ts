import { describe, it, expect } from 'bun:test';
import { join } from 'node:path';

const projectRoot = join(import.meta.dir, '../..');

async function run(args: string[]) {
  const proc = Bun.spawn([process.execPath, ...args], {
    cwd: projectRoot,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const [stdout, stderr] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  return { stdout, stderr, exitCode: await proc.exited };
}

describe('when opting out of telemetry from the CLI', () => {
  it.each<[string, string]>([
    ['help', '--no-telemetry'],
    ['--no-telemetry', 'help'],
  ])('accepts %j %j without an argument error', async (first: string, second: string) => {
    // Bun runs the TypeScript entry point directly, as `bun run try` does.
    const sut = await run(['bin/cli.ts', first, second]);

    expect(sut.exitCode).toBe(0);
    expect(sut.stdout).toContain('Usage:');
    expect(sut.stderr).not.toContain('Unknown argument');
  });
});
