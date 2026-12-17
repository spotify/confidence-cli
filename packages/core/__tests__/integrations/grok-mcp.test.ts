import { describe, it, expect, mock } from 'bun:test';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildTestJwt } from '@spotify-confidence/testing/auth';
import { createProjectDir } from '@spotify-confidence/testing/scaffold';
import { stubEnv } from '@spotify-confidence/testing/mocks';
import type { McpServerStatus } from '@integrations/mcp/servers.js';

const execFile = mock();

mock.module('@exec/exec.js', () => ({
  execFile: (cmd: string, args: string[]) => execFile(cmd, args) as Promise<{ stdout: string }>,
}));

const { connectMcpServer, detectMcpStatuses, disconnectMcpServer } =
  await import('@integrations/grok/mcp/index.js');

/** A `grok` whose `mcp list --json` reports `servers`, with its home in a temp dir. */
function fakeGrok(servers: unknown[] = []) {
  const home = createProjectDir('empty');
  stubEnv('GROK_HOME', home.path);
  execFile.mockImplementation((_cmd: string, args: string[]) =>
    Promise.resolve({ stdout: args[1] === 'list' ? JSON.stringify(servers) : '' }),
  );

  return {
    configPath: join(home.path, 'config.toml'),
    [Symbol.dispose]() {
      execFile.mockReset();
      home[Symbol.dispose]();
    },
  };
}

describe('grok connectMcpServer', () => {
  it('writes the server and its auth header to the user config in the `grok mcp add` shape', async () => {
    using grok = fakeGrok();

    await connectMcpServer({
      serverName: 'confidence-flags',
      projectDir: '/p',
      accessToken: 'tok',
    });

    const config = readFileSync(grok.configPath, 'utf-8');
    expect(config).toContain(
      '[mcp_servers.confidence-flags]\nurl = "https://mcp.confidence.dev/mcp/flags"',
    );
    expect(config).toContain('[mcp_servers.confidence-flags.headers]');
    expect(config).toContain('"Authorization" = "Bearer tok"');
  });

  it('never puts the access token on a command line', async () => {
    using _grok = fakeGrok();

    await connectMcpServer({
      serverName: 'confidence-flags',
      projectDir: '/p',
      accessToken: 'tok',
    });

    expect(JSON.stringify(execFile.mock.calls)).not.toContain('tok');
  });

  it('replaces an earlier entry and keeps the rest of the config', async () => {
    // Arrange
    using grok = fakeGrok();
    mkdirSync(join(grok.configPath, '..'), { recursive: true });
    writeFileSync(
      grok.configPath,
      '[cli]\ninstaller = "internal"\n\n[mcp_servers.confidence-flags]\nurl = "old"\n\n[mcp_servers.confidence-flags.headers]\n"Authorization" = "Bearer old"\n',
    );

    // Act
    await connectMcpServer({
      serverName: 'confidence-flags',
      projectDir: '/p',
      accessToken: 'new',
    });

    // Assert
    const config = readFileSync(grok.configPath, 'utf-8');
    expect(config).toContain('[cli]\ninstaller = "internal"');
    expect(config).not.toContain('old');
    expect(config).toContain('"Authorization" = "Bearer new"');
  });

  it('removes a project-scope entry that would shadow the user one', async () => {
    using _grok = fakeGrok([{ name: 'confidence-flags', scope: 'project' }]);

    await connectMcpServer({
      serverName: 'confidence-flags',
      projectDir: '/p',
      accessToken: 'tok',
    });

    expect(execFile).toHaveBeenCalledWith('grok', [
      'mcp',
      'remove',
      '--scope',
      'project',
      'confidence-flags',
    ]);
  });
});

describe('grok detectMcpStatuses', () => {
  it.each<[string, McpServerStatus]>([
    [buildTestJwt({ exp: Math.floor(Date.now() / 1000) - 60 }), 'auth-expired'],
    [buildTestJwt(), 'connected'],
  ])('reads the token from the user-scope entry (%#)', async (token, expected) => {
    using _grok = fakeGrok([
      { name: 'confidence-flags', scope: 'user', headers: { Authorization: `Bearer ${token}` } },
    ]);

    const sut = await detectMcpStatuses('/p');

    expect(sut['confidence-flags']).toBe(expected);
  });

  it('ignores entries outside the user scope', async () => {
    using _grok = fakeGrok([
      {
        name: 'confidence-flags',
        scope: 'project',
        headers: { Authorization: `Bearer ${buildTestJwt()}` },
      },
    ]);

    const sut = await detectMcpStatuses('/p');

    expect(sut['confidence-flags']).toBe('not-installed');
  });
});

describe('grok disconnectMcpServer', () => {
  it('removes the user-scope entry only', async () => {
    using _grok = fakeGrok([{ name: 'confidence-flags', scope: 'user' }]);

    await disconnectMcpServer({ serverName: 'confidence-flags', projectDir: '/p' });

    expect(execFile).toHaveBeenCalledWith('grok', [
      'mcp',
      'remove',
      '--scope',
      'user',
      'confidence-flags',
    ]);
  });

  it('leaves a project-scope entry alone', async () => {
    using _grok = fakeGrok([{ name: 'confidence-flags', scope: 'project' }]);

    await disconnectMcpServer({ serverName: 'confidence-flags', projectDir: '/p' });

    expect(execFile).not.toHaveBeenCalledWith('grok', expect.arrayContaining(['remove']));
  });
});
