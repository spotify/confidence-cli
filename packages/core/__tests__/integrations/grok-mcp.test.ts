import { buildTestJwt } from '@spotify-confidence/testing/auth';
import {
  connectMcpServer,
  detectMcpStatuses,
  disconnectMcpServer,
} from '@integrations/grok/mcp/index.js';

const execFile = vi.fn();

vi.mock('@exec/exec.js', () => ({
  execFile: (cmd: string, args: string[]) => execFile(cmd, args) as Promise<{ stdout: string }>,
}));

function grokLists(servers: unknown[]) {
  execFile.mockImplementation((_cmd: string, args: string[]) =>
    Promise.resolve({ stdout: args[1] === 'list' ? JSON.stringify(servers) : '' }),
  );
}

beforeEach(() => {
  execFile.mockReset();
});

describe('grok MCP servers', () => {
  it('registers the server in the user config with its auth header', async () => {
    grokLists([]);

    await connectMcpServer({
      serverName: 'confidence-flags',
      projectDir: '/p',
      accessToken: 'tok',
    });

    expect(execFile).toHaveBeenCalledWith(
      'grok',
      expect.arrayContaining([
        'mcp',
        'add',
        '--scope',
        'user',
        'confidence-flags',
        '--header',
        'Authorization: Bearer tok',
      ]),
    );
  });

  it.each([
    [buildTestJwt({ exp: Math.floor(Date.now() / 1000) - 60 }), 'auth-expired'],
    [buildTestJwt(), 'connected'],
  ])('reads the stored token from `grok mcp list` (%#)', async (token, expected) => {
    grokLists([{ name: 'confidence-flags', headers: { Authorization: `Bearer ${token}` } }]);

    const sut = await detectMcpStatuses('/p');

    expect(sut['confidence-flags']).toBe(expected);
  });

  it('reports servers missing from `grok mcp list` as not installed', async () => {
    grokLists([]);

    const sut = await detectMcpStatuses('/p');

    expect(sut['confidence-flags']).toBe('not-installed');
  });

  it('removes a configured server', async () => {
    grokLists([{ name: 'confidence-flags' }]);

    await disconnectMcpServer({ serverName: 'confidence-flags', projectDir: '/p' });

    expect(execFile).toHaveBeenCalledWith('grok', ['mcp', 'remove', 'confidence-flags']);
  });

  it('does nothing when disconnecting a server that is not configured', async () => {
    grokLists([]);

    await disconnectMcpServer({ serverName: 'confidence-flags', projectDir: '/p' });

    expect(execFile).not.toHaveBeenCalledWith('grok', expect.arrayContaining(['remove']));
  });
});
