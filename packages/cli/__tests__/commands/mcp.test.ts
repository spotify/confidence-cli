import { resolve } from 'node:path';
import { buildTestJwt, prepareAuthTokens, fakeAuthSession } from '@spotify-confidence/testing/auth';
import { captureOutput } from '../helpers/capture.js';
import { createMockIntegration } from '../helpers/mock-integration.js';
import { runCli as run } from '../helpers/run-command.js';

const mockIntegration = createMockIntegration({
  detectMcpStatuses: vi.fn().mockResolvedValue({
    'confidence-flags': 'installed',
    'confidence-docs': 'installed',
  }),
});

const mockAuthenticate = vi.fn().mockResolvedValue({
  accessToken: buildTestJwt({ email: 'test@example.com' }),
  region: 'EU',
});

vi.mock('@spotify-confidence/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@spotify-confidence/core')>();
  return {
    ...actual,
    getIntegration: () => mockIntegration,
    getIntegrations: () => [mockIntegration],
    authenticate: (...args: unknown[]) => mockAuthenticate(...args),
    startAuthentication: fakeAuthSession((opts: unknown) => mockAuthenticate(opts)),
  };
});

describe('mcp list', () => {
  it('outputs available servers as JSON', async () => {
    using output = captureOutput();

    await run(['mcp', 'list', '--json']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'confidence-flags' }),
        expect.objectContaining({ name: 'confidence-docs' }),
      ]),
    );
  });

  it('outputs available servers as a table', async () => {
    using output = captureOutput();

    await run(['mcp', 'list', '--output', 'table']);

    expect(output.stdout).toContain('confidence-flags');
    expect(output.stdout).toContain('confidence-docs');
    expect(output.stdout).toContain('Server');
  });
});

describe('mcp status', () => {
  it('outputs server statuses as JSON', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['mcp', 'status', '--ide', 'claude', '--json']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ server: 'confidence-flags', status: 'Installed' }),
        expect.objectContaining({ server: 'confidence-docs', status: 'Installed' }),
      ]),
    );
  });
});

describe('mcp install', () => {
  it('connects all MCP servers', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();

    await run(['mcp', 'install', '--ide', 'claude']);

    expect(mockIntegration.connectMcpServer).toHaveBeenCalledTimes(2);
    expect(mockIntegration.connectMcpServer).toHaveBeenCalledWith(
      expect.objectContaining({ serverName: 'confidence-flags' }),
    );
    expect(mockIntegration.connectMcpServer).toHaveBeenCalledWith(
      expect.objectContaining({ serverName: 'confidence-docs' }),
    );
  });

  it('reports failure to stderr when a connection fails', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    vi.mocked(mockIntegration.connectMcpServer).mockRejectedValueOnce(
      new Error('connection refused'),
    );

    await run(['mcp', 'install', '--ide', 'claude']);

    expect(output.stderr).toContain('connection refused');
  });

  it('continues installing remaining servers after a failure', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    vi.mocked(mockIntegration.connectMcpServer).mockRejectedValueOnce(
      new Error('connection refused'),
    );

    await run(['mcp', 'install', '--ide', 'claude']);

    expect(mockIntegration.connectMcpServer).toHaveBeenCalledTimes(2);
  });
});

describe('mcp uninstall', () => {
  it('disconnects all MCP servers', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();

    await run(['mcp', 'uninstall', '--ide', 'claude']);

    expect(mockIntegration.disconnectMcpServer).toHaveBeenCalledTimes(2);
  });
});

describe('mcp auth', () => {
  it('reinstalls only the servers an older CLI installed with a token', async () => {
    using _output = captureOutput();
    vi.mocked(mockIntegration.detectMcpStatuses).mockResolvedValueOnce({
      'confidence-flags': 'needs-update',
      'confidence-docs': 'installed',
    });

    await run(['mcp', 'auth', '--ide', 'claude']);

    expect(mockIntegration.connectMcpServer).toHaveBeenCalledTimes(1);
    expect(mockIntegration.connectMcpServer).toHaveBeenCalledWith(
      expect.objectContaining({ serverName: 'confidence-flags' }),
    );
  });

  it('explains how to sign in when every server is up to date', async () => {
    using output = captureOutput();

    await run(['mcp', 'auth', '--ide', 'claude']);

    expect(output.stdout + output.stderr).toContain('run /mcp');
    expect(mockIntegration.connectMcpServer).not.toHaveBeenCalled();
  });
});

describe('--dry-run', () => {
  it('prints payload and skips install', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['mcp', 'install', '--ide', 'claude', '--dry-run']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.action).toBe('install');
    expect(parsed.servers).toContain('confidence-flags');
    expect(mockIntegration.connectMcpServer).not.toHaveBeenCalled();
  });

  it('prints payload and skips uninstall', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['mcp', 'uninstall', '--ide', 'claude', '--dry-run']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.action).toBe('uninstall');
    expect(mockIntegration.disconnectMcpServer).not.toHaveBeenCalled();
  });

  it('prints payload and skips auth refresh', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['mcp', 'auth', '--ide', 'claude', '--dry-run']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.action).toBe('auth');
    expect(mockAuthenticate).not.toHaveBeenCalled();
    expect(mockIntegration.connectMcpServer).not.toHaveBeenCalled();
  });
});

describe('without a Confidence login', () => {
  it('installs the servers and says how the agent signs in to them', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['mcp', 'install', '--ide', 'claude']);

    expect(mockAuthenticate).not.toHaveBeenCalled();
    expect(mockIntegration.connectMcpServer).toHaveBeenCalledTimes(2);
    expect(output.stdout + output.stderr).toContain('run /mcp');
  });
});

describe('--dir', () => {
  it('passes cwd when --dir is omitted', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();

    await run(['mcp', 'install', '--ide', 'claude']);

    expect(mockIntegration.connectMcpServer).toHaveBeenCalledWith(
      expect.objectContaining({ projectDir: process.cwd() }),
    );
  });

  it('resolves --dir to an absolute path', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();

    await run(['mcp', 'install', '--ide', 'claude', '--dir', 'some/relative/path']);

    expect(mockIntegration.connectMcpServer).toHaveBeenCalledWith(
      expect.objectContaining({ projectDir: resolve('some/relative/path') }),
    );
  });

  it('passes --dir through to status detection', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();

    await run(['mcp', 'status', '--ide', 'claude', '--dir', '/tmp/my-project', '--json']);

    expect(mockIntegration.detectMcpStatuses).toHaveBeenCalledWith(resolve('/tmp/my-project'));
  });

  it('passes --dir through to the auth update', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    vi.mocked(mockIntegration.detectMcpStatuses).mockResolvedValueOnce({
      'confidence-flags': 'needs-update',
      'confidence-docs': 'installed',
    });

    await run(['mcp', 'auth', '--ide', 'claude', '--dir', '/tmp/my-project']);

    expect(mockIntegration.connectMcpServer).toHaveBeenCalledWith(
      expect.objectContaining({ projectDir: resolve('/tmp/my-project') }),
    );
  });
});
