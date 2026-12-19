import { describe, it, expect, mock } from 'bun:test';
import { approveDeviceLogin } from '@spotify-confidence/testing';
import { resolve } from 'node:path';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { createMockIntegration } from '../helpers/mock-integration.js';
import { mocked } from '@spotify-confidence/testing/mocks';

const mockIntegration = createMockIntegration({
  detectMcpStatuses: mock().mockResolvedValue({
    'confidence-flags': 'connected',
    'confidence-docs': 'connected',
  }),
});

const realCore = { ...(await import('@spotify-confidence/core')) };
mock.module('@spotify-confidence/core', () => {
  const actual = realCore;
  return {
    ...actual,
    getIntegration: () => mockIntegration,
    getIntegrations: () => [mockIntegration],
  };
});

const { readCredentials } = await import('@spotify-confidence/core');
const { captureOutput } = await import('../helpers/capture.js');
const { runCli: run } = await import('../helpers/run-command.js');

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
        expect.objectContaining({ server: 'confidence-flags', status: 'Connected' }),
        expect.objectContaining({ server: 'confidence-docs', status: 'Connected' }),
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
    mocked(mockIntegration.connectMcpServer).mockRejectedValueOnce(new Error('connection refused'));

    await run(['mcp', 'install', '--ide', 'claude']);

    expect(output.stderr).toContain('connection refused');
  });

  it('continues installing remaining servers after a failure', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    mocked(mockIntegration.connectMcpServer).mockRejectedValueOnce(new Error('connection refused'));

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
  it('re-authenticates and reconnects all servers', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    const token = approveDeviceLogin();

    await run(['mcp', 'auth', '--ide', 'claude']);

    expect(readCredentials()?.accessToken).toBe(token);
    expect(mockIntegration.connectMcpServer).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: token }),
    );
    expect(mockIntegration.connectMcpServer).toHaveBeenCalledTimes(2);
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
    expect(output.stderr).not.toContain('Open this link');
    expect(mockIntegration.connectMcpServer).not.toHaveBeenCalled();
  });
});

describe('--profile', () => {
  it.each(['install', 'auth'])(
    'saves the approved %s session only in the requested profile',
    async (action) => {
      using _auth = prepareAuthTokens('valid');
      using _output = captureOutput();
      const previous = readCredentials();
      const token = approveDeviceLogin();

      await run(['mcp', action, '--ide', 'claude', '--profile', 'staging']);

      expect(readCredentials('staging')?.accessToken).toBe(token);
      expect(readCredentials()).toEqual(previous);
    },
  );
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

  it('passes --dir through to auth refresh', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();

    approveDeviceLogin();
    await run(['mcp', 'auth', '--ide', 'claude', '--dir', '/tmp/my-project']);

    expect(mockIntegration.connectMcpServer).toHaveBeenCalledWith(
      expect.objectContaining({ projectDir: resolve('/tmp/my-project') }),
    );
  });
});
