import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createProjectDir, isolateHome } from '@spotify-confidence/testing/scaffold';

const execFile = vi.fn().mockResolvedValue({ stdout: '' });

vi.mock('@exec/exec.js', () => ({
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
  it('writes the server url to the global config without a token', async () => {
    using project = createProjectDir('empty');
    using _home = isolateHome(project.path);
    const sut = await loadConnect();

    await sut({ serverName: 'confidence-flags', projectDir: project.path });

    const config = readGlobalConfig(project.path);
    expect(config).toContain('[mcp_servers.confidence-flags]');
    expect(config).not.toContain('Authorization');
  });

  it('replaces an entry an older CLI wrote with a token', async () => {
    // Arrange
    using project = createProjectDir('empty');
    using _home = isolateHome(project.path);
    mkdirSync(join(project.path, '.codex'), { recursive: true });
    writeFileSync(
      join(project.path, '.codex', 'config.toml'),
      '[mcp_servers.confidence-flags]\nurl = "https://mcp.confidence.dev/mcp/flags"\nhttp_headers = { "Authorization" = "Bearer old" }\n',
    );
    const sut = await loadConnect();

    // Act
    await sut({ serverName: 'confidence-flags', projectDir: project.path });

    // Assert
    const config = readGlobalConfig(project.path);
    expect(config.match(/\[mcp_servers\.confidence-flags\]/g)).toHaveLength(1);
    expect(config).not.toContain('Bearer old');
  });
});
