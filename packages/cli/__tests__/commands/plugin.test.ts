import { describe, it, expect, mock } from 'bun:test';
import { resolve } from 'node:path';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { createMockIntegration } from '../helpers/mock-integration.js';

const mockIntegration = createMockIntegration();

const mockInstallPlugin = mock().mockResolvedValue('cli');
const mockUpdatePlugin = mock().mockResolvedValue('cli');
const mockUninstallPlugin = mock().mockResolvedValue(undefined);

const realCore = { ...(await import('@spotify-confidence/core')) };
mock.module('@spotify-confidence/core', () => {
  const actual = realCore;
  return {
    ...actual,
    getIntegration: () => mockIntegration,
    getIntegrations: () => [mockIntegration],
    installPlugin: (...args: unknown[]) => mockInstallPlugin(...args),
    updatePlugin: (...args: unknown[]) => mockUpdatePlugin(...args),
    uninstallPlugin: (...args: unknown[]) => mockUninstallPlugin(...args),
  };
});

const { captureOutput } = await import('../helpers/capture.js');
const { runCli: run } = await import('../helpers/run-command.js');

describe('--dry-run', () => {
  it('prints payload and skips install', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['plugin', 'install', '--ide', 'claude', '--dry-run']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.action).toBe('install');
    expect(parsed.ide).toBe('claude');
    expect(mockInstallPlugin).not.toHaveBeenCalled();
  });

  it('prints payload and skips update', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['plugin', 'update', '--ide', 'claude', '--dry-run']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.action).toBe('update');
    expect(mockUpdatePlugin).not.toHaveBeenCalled();
  });

  it('prints payload and skips uninstall', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['plugin', 'uninstall', '--ide', 'claude', '--dry-run']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.action).toBe('uninstall');
    expect(mockUninstallPlugin).not.toHaveBeenCalled();
  });
});

describe('plugin install', () => {
  it('installs the plugin for the specified IDE with default project scope', async () => {
    using _auth = prepareAuthTokens('none');
    using _output = captureOutput();

    await run(['plugin', 'install', '--ide', 'claude']);

    expect(mockInstallPlugin).toHaveBeenCalledWith('claude', process.cwd(), 'project');
  });

  it('passes --dir as project directory', async () => {
    using _auth = prepareAuthTokens('none');
    using _output = captureOutput();

    await run(['plugin', 'install', '--ide', 'claude', '--dir', 'some/relative/path']);

    expect(mockInstallPlugin).toHaveBeenCalledWith(
      'claude',
      resolve('some/relative/path'),
      'project',
    );
  });

  it('passes --scope to the installer', async () => {
    using _auth = prepareAuthTokens('none');
    using _output = captureOutput();

    await run(['plugin', 'install', '--ide', 'claude', '--scope', 'global']);

    expect(mockInstallPlugin).toHaveBeenCalledWith('claude', process.cwd(), 'global');
  });

  it('reports failure to stderr', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    mockInstallPlugin.mockRejectedValueOnce(new Error('install failed'));

    await run(['plugin', 'install', '--ide', 'claude']);

    expect(output.stderr).toContain('install failed');
  });
});

describe('plugin update', () => {
  it('updates the plugin for the specified IDE with default project scope', async () => {
    using _auth = prepareAuthTokens('none');
    using _output = captureOutput();

    await run(['plugin', 'update', '--ide', 'claude']);

    expect(mockUpdatePlugin).toHaveBeenCalledWith('claude', process.cwd(), 'project');
  });

  it('passes --dir as project directory', async () => {
    using _auth = prepareAuthTokens('none');
    using _output = captureOutput();

    await run(['plugin', 'update', '--ide', 'claude', '--dir', '/tmp/my-project']);

    expect(mockUpdatePlugin).toHaveBeenCalledWith('claude', resolve('/tmp/my-project'), 'project');
  });

  it('passes --scope to the updater', async () => {
    using _auth = prepareAuthTokens('none');
    using _output = captureOutput();

    await run(['plugin', 'update', '--ide', 'claude', '--scope', 'local']);

    expect(mockUpdatePlugin).toHaveBeenCalledWith('claude', process.cwd(), 'local');
  });

  it('reports failure to stderr', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    mockUpdatePlugin.mockRejectedValueOnce(new Error('update failed'));

    await run(['plugin', 'update', '--ide', 'claude']);

    expect(output.stderr).toContain('update failed');
  });
});

describe('plugin uninstall', () => {
  it('uninstalls the plugin for the specified IDE with default project scope', async () => {
    using _auth = prepareAuthTokens('none');
    using _output = captureOutput();

    await run(['plugin', 'uninstall', '--ide', 'claude']);

    expect(mockUninstallPlugin).toHaveBeenCalledWith('claude', process.cwd(), 'project');
  });

  it('passes --dir as project directory', async () => {
    using _auth = prepareAuthTokens('none');
    using _output = captureOutput();

    await run(['plugin', 'uninstall', '--ide', 'claude', '--dir', '/tmp/my-project']);

    expect(mockUninstallPlugin).toHaveBeenCalledWith(
      'claude',
      resolve('/tmp/my-project'),
      'project',
    );
  });

  it('passes --scope to the uninstaller', async () => {
    using _auth = prepareAuthTokens('none');
    using _output = captureOutput();

    await run(['plugin', 'uninstall', '--ide', 'claude', '--scope', 'global']);

    expect(mockUninstallPlugin).toHaveBeenCalledWith('claude', process.cwd(), 'global');
  });

  it('reports failure to stderr', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    mockUninstallPlugin.mockRejectedValueOnce(new Error('uninstall failed'));

    await run(['plugin', 'uninstall', '--ide', 'claude']);

    expect(output.stderr).toContain('uninstall failed');
  });
});
