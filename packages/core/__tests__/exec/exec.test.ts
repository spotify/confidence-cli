import { describe, it, expect } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isWindows } from '@spotify-confidence/shared-kernel';
import { stubPathCommands } from '@spotify-confidence/testing/scaffold';
import { execFile } from '@exec/exec.js';
import { followPromptFile } from '@integrations/prompt-file.js';

/** A PATH directory holding an npm-style `.cmd` shim that echoes its arguments. */
function cmdShimOnPath(name: string) {
  const dir = mkdtempSync(join(tmpdir(), 'confidence-cmd-'));
  writeFileSync(join(dir, `${name}.cmd`), '@echo %*\r\n');
  return {
    env: { ...process.env, PATH: dir, Path: dir },
    [Symbol.dispose]() {
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

describe('execFile', () => {
  it('reports a missing command with ENOENT', async () => {
    const sut = execFile('confidence-test-missing-cli', []);

    await expect(sut).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('resolves commands against the current process.env.PATH', async () => {
    using _path = stubPathCommands();

    const sut = execFile('git', ['--version']);

    await expect(sut).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('rejects with the exit code and stderr when the command fails', async () => {
    const sut = execFile(process.execPath, ['-e', 'console.error("boom"); process.exit(3)']);

    await expect(sut).rejects.toMatchObject({ code: 3, stderr: expect.stringContaining('boom') });
  });

  it.each(['stdout', 'stderr'])(
    'rejects excessive %s instead of returning partial output',
    async (stream) => {
      const sut = execFile(process.execPath, [
        '-e',
        `process.${stream}.write('x'.repeat(1024 * 1024 + 1))`,
      ]);

      await expect(sut).rejects.toThrow(`${stream} exceeded`);
    },
  );

  it.skipIf(!isWindows)('runs an npm .cmd shim from PATH with a prompt-file argument', async () => {
    using shim = cmdShimOnPath('agent');
    const arg = followPromptFile('.confidence/prompt-abc123/agent-prompt.md');

    const sut = await execFile('agent', [arg], { env: shim.env });

    expect(sut.stdout).toContain(arg);
  });
});
