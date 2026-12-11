import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createProjectDir } from '@spotify-confidence/testing/scaffold';
import {
  connectMcpServer,
  detectMcpStatuses,
  disconnectMcpServer,
} from '@integrations/grok/mcp/index.js';

const execFile = vi.fn();

vi.mock('@exec/exec.js', () => ({
  execFile: (cmd: string, args: string[]) => execFile(cmd, args) as Promise<{ stdout: string }>,
}));

/** A `grok` whose `mcp list --json` reports `servers`, with its home in a temp dir. */
function fakeGrok(servers: unknown[] = []) {
  const home = createProjectDir('empty');
  vi.stubEnv('GROK_HOME', home.path);
  execFile.mockImplementation((_cmd: string, args: string[]) =>
    Promise.resolve({ stdout: args[1] === 'list' ? JSON.stringify(servers) : '' }),
  );

  return {
    configPath: join(home.path, 'config.toml'),
    [Symbol.dispose]() {
      execFile.mockReset();
      vi.unstubAllEnvs();
      home[Symbol.dispose]();
    },
  };
}

describe('grok connectMcpServer', () => {
  it('writes the server to the user config in the `grok mcp add` shape, without a token', async () => {
    using grok = fakeGrok();

    await connectMcpServer({ serverName: 'confidence-flags', projectDir: '/p' });

    const config = readFileSync(grok.configPath, 'utf-8');
    expect(config).toContain(
      '[mcp_servers.confidence-flags]\nurl = "https://mcp.confidence.dev/mcp/flags"',
    );
    expect(config).not.toContain('Authorization');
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
    await connectMcpServer({ serverName: 'confidence-flags', projectDir: '/p' });

    // Assert
    const config = readFileSync(grok.configPath, 'utf-8');
    expect(config).toContain('[cli]\ninstaller = "internal"');
    expect(config).not.toContain('old');
    expect(config).not.toContain('Authorization');
  });

  it('removes a project-scope entry that would shadow the user one', async () => {
    using _grok = fakeGrok([{ name: 'confidence-flags', scope: 'project' }]);

    await connectMcpServer({ serverName: 'confidence-flags', projectDir: '/p' });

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
  it.each([
    [{}, 'installed'],
    [{ Authorization: 'Bearer old' }, 'needs-update'],
  ])('reports a user-scope entry with headers %j as %s', async (headers, expected) => {
    using _grok = fakeGrok([{ name: 'confidence-flags', scope: 'user', headers }]);

    const sut = await detectMcpStatuses('/p');

    expect(sut['confidence-flags']).toBe(expected);
  });

  it('ignores entries outside the user scope', async () => {
    using _grok = fakeGrok([
      {
        name: 'confidence-flags',
        scope: 'project',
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
