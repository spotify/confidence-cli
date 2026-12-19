import { describe, it, expect, beforeEach, mock } from 'bun:test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  createProjectDir,
  isolateHome,
  writeClaudeSettings,
  writeCodexConfig,
  writeCursorMcpConfig,
  writeCursorCliConfig,
} from '@spotify-confidence/testing/scaffold';

const execFile = mock().mockResolvedValue({ stdout: '' });

mock.module('@exec/exec.js', () => ({
  execFile: (cmd: string, args: string[], opts?: Record<string, unknown>) =>
    execFile(cmd, args, opts) as Promise<{ stdout: string }>,
}));

beforeEach(() => {
  execFile.mockReset().mockResolvedValue({ stdout: '' });
});

describe('claude disconnectMcpServer', () => {
  async function loadDisconnect() {
    const mod = await import('@integrations/claude/mcp/index.js');
    return mod.disconnectMcpServer;
  }

  it.each(['local', 'project', 'user'] as const)(
    'calls claude mcp remove with %s scope',
    async (scope) => {
      const sut = await loadDisconnect();

      await sut({ serverName: 'confidence-flags', projectDir: '/project' });

      expect(execFile).toHaveBeenCalledWith(
        'claude',
        ['mcp', 'remove', '--scope', scope, 'confidence-flags'],
        { cwd: '/project' },
      );
    },
  );

  it('removes the tool permission from settings.local.json', async () => {
    using project = createProjectDir('empty');
    writeClaudeSettings(project.path, {
      permissions: { allow: ['mcp__confidence-flags__*', 'mcp__other__*'] },
    });
    const sut = await loadDisconnect();

    await sut({ serverName: 'confidence-flags', projectDir: project.path });

    const settings = JSON.parse(
      readFileSync(join(project.path, '.claude', 'settings.local.json'), 'utf-8'),
    );
    expect(settings.permissions.allow).toEqual(['mcp__other__*']);
  });

  it('leaves a malformed settings.local.json untouched and names it in the error', async () => {
    // Arrange
    using project = createProjectDir('empty');
    const settingsPath = join(project.path, '.claude', 'settings.local.json');
    writeClaudeSettings(project.path, {});
    writeFileSync(settingsPath, '{ not json');
    const sut = await loadDisconnect();

    // Act
    const result = sut({ serverName: 'confidence-flags', projectDir: project.path });

    // Assert
    await expect(result).rejects.toThrow(settingsPath);
    expect(readFileSync(settingsPath, 'utf-8')).toBe('{ not json');
  });

  it('does not fail when settings.local.json does not exist', async () => {
    using project = createProjectDir('empty');
    const sut = await loadDisconnect();

    await expect(
      sut({ serverName: 'confidence-flags', projectDir: project.path }),
    ).resolves.toBeUndefined();
  });

  it('cleans settings even when claude mcp remove fails', async () => {
    using project = createProjectDir('empty');
    writeClaudeSettings(project.path, {
      permissions: { allow: ['mcp__confidence-flags__*'] },
    });
    execFile.mockRejectedValue(new Error('claude not found'));
    const sut = await loadDisconnect();

    await sut({ serverName: 'confidence-flags', projectDir: project.path });

    const settings = JSON.parse(
      readFileSync(join(project.path, '.claude', 'settings.local.json'), 'utf-8'),
    );
    expect(settings.permissions.allow).toEqual([]);
  });
});

describe('cursor disconnectMcpServer', () => {
  async function loadDisconnect() {
    const mod = await import('@integrations/cursor/mcp/index.js');
    return mod.disconnectMcpServer;
  }

  it('removes the server from global config and CLI permissions', async () => {
    using project = createProjectDir('empty');
    using home = createProjectDir('empty');
    using _home = isolateHome(home.path);
    writeCursorMcpConfig(home.path, {
      mcpServers: {
        'confidence-flags': { type: 'http', url: 'https://example.com' },
        'other-server': { type: 'http', url: 'https://other.com' },
      },
    });
    writeCursorCliConfig(project.path, {
      permissions: { allow: ['Mcp(confidence-flags:*)', 'Mcp(other:*)'], deny: [] },
    });

    const sut = await loadDisconnect();

    await sut({ serverName: 'confidence-flags', projectDir: project.path });

    const globalMcp = JSON.parse(readFileSync(join(home.path, '.cursor', 'mcp.json'), 'utf-8'));
    expect(globalMcp.mcpServers).not.toHaveProperty('confidence-flags');
    expect(globalMcp.mcpServers).toHaveProperty('other-server');

    const updatedCli = JSON.parse(readFileSync(join(project.path, '.cursor', 'cli.json'), 'utf-8'));
    expect(updatedCli.permissions.allow).toEqual(['Mcp(other:*)']);
  });

  it('does not fail when config files do not exist', async () => {
    using project = createProjectDir('empty');
    using _home = isolateHome(project.path);
    const sut = await loadDisconnect();

    await expect(
      sut({ serverName: 'confidence-flags', projectDir: project.path }),
    ).resolves.toBeUndefined();
  });
});

describe('codex disconnectMcpServer', () => {
  async function loadDisconnect() {
    const mod = await import('@integrations/codex/mcp/index.js');
    return mod.disconnectMcpServer;
  }

  it('removes the server section from project and global configs', async () => {
    using project = createProjectDir('empty');
    using _home = isolateHome(project.path);
    const toml = [
      '[mcp_servers.confidence-flags]',
      'url = "https://example.com"',
      '',
      '[mcp_servers.other-server]',
      'url = "https://other.com"',
    ].join('\n');
    writeCodexConfig(project.path, toml);

    const sut = await loadDisconnect();

    await sut({ serverName: 'confidence-flags', projectDir: project.path });

    const updated = readFileSync(join(project.path, '.codex', 'config.toml'), 'utf-8');
    expect(updated).not.toContain('confidence-flags');
    expect(updated).toContain('[mcp_servers.other-server]');
  });

  it('does not fail when config files do not exist', async () => {
    using project = createProjectDir('empty');
    using _home = isolateHome(project.path);
    const sut = await loadDisconnect();

    await expect(
      sut({ serverName: 'confidence-flags', projectDir: project.path }),
    ).resolves.toBeUndefined();
  });
});
