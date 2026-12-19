import { describe, it, expect, beforeEach, mock } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createProjectDir, isolateHome } from '@spotify-confidence/testing/scaffold';

const execFile = mock().mockResolvedValue({ stdout: '' });

mock.module('@exec/exec.js', () => ({
  execFile: (cmd: string, args: string[], opts?: Record<string, unknown>) =>
    execFile(cmd, args, opts) as Promise<{ stdout: string }>,
}));

beforeEach(() => {
  execFile.mockReset().mockResolvedValue({ stdout: '' });
});

async function loadConnect() {
  const mod = await import('@integrations/codex/mcp/index.js');
  return mod.connectMcpServer;
}

function readGlobalConfig(home: string) {
  return readFileSync(join(home, '.codex', 'config.toml'), 'utf-8');
}

describe('codex connectMcpServer', () => {
  it('writes the server url and auth header to the global config', async () => {
    using project = createProjectDir('empty');
    using _home = isolateHome(project.path);
    const sut = await loadConnect();

    await sut({ serverName: 'confidence-flags', projectDir: project.path, accessToken: 'tok' });

    const config = readGlobalConfig(project.path);
    expect(config).toContain('[mcp_servers.confidence-flags]');
    expect(config).toContain('"Authorization" = "Bearer tok"');
  });

  it('escapes quotes and backslashes in header values', async () => {
    using project = createProjectDir('empty');
    using _home = isolateHome(project.path);
    const sut = await loadConnect();

    await sut({
      serverName: 'confidence-flags',
      projectDir: project.path,
      accessToken: 'a"b\\c',
    });

    expect(readGlobalConfig(project.path)).toContain('"Authorization" = "Bearer a\\"b\\\\c"');
  });

  it('replaces the previous entry when reconnecting', async () => {
    using project = createProjectDir('empty');
    using _home = isolateHome(project.path);
    const sut = await loadConnect();

    await sut({ serverName: 'confidence-flags', projectDir: project.path, accessToken: 'old' });
    await sut({ serverName: 'confidence-flags', projectDir: project.path, accessToken: 'new' });

    const config = readGlobalConfig(project.path);
    expect(config.match(/\[mcp_servers\.confidence-flags\]/g)).toHaveLength(1);
    expect(config).toContain('Bearer new');
    expect(config).not.toContain('Bearer old');
  });
});
