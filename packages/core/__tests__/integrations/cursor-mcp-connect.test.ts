import { describe, it, expect, mock } from 'bun:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createProjectDir, isolateHome } from '@spotify-confidence/testing/scaffold';

const execFile = mock();

mock.module('@exec/exec.js', () => ({
  execFile: (cmd: string, args: string[]) => execFile(cmd, args) as Promise<{ stdout: string }>,
}));

const { connectMcpServer } = await import('@integrations/cursor/mcp/index.js');

describe('cursor connectMcpServer', () => {
  it('succeeds with the config written when `cursor agent mcp enable` fails', async () => {
    // Arrange
    using project = createProjectDir('empty');
    using _home = isolateHome(project.path);
    execFile.mockRejectedValue(Object.assign(new Error('Not logged in'), { code: 1 }));

    // Act
    const sut = connectMcpServer({
      serverName: 'confidence-flags',
      projectDir: project.path,
      accessToken: 'tok',
    });

    // Assert
    await expect(sut).resolves.toBeUndefined();
    expect(existsSync(join(project.path, '.cursor', 'mcp.json'))).toBe(true);
  });
});
