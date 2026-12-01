import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createProjectDir, isolateHome } from '@spotify-confidence/testing/scaffold';
import { buildTestJwt } from '@spotify-confidence/testing/auth';
import {
  connectMcpServer,
  detectMcpStatuses,
  disconnectMcpServer,
} from '@integrations/grok/mcp/index.js';

function readGlobalConfig(home: string) {
  return readFileSync(join(home, '.grok', 'config.toml'), 'utf-8');
}

describe('grok MCP servers', () => {
  it('writes the server url and auth header in the shape `grok mcp add` writes', async () => {
    using project = createProjectDir('empty');
    using _home = isolateHome(project.path);

    await connectMcpServer({
      serverName: 'confidence-flags',
      projectDir: project.path,
      accessToken: 'tok',
    });

    const config = readGlobalConfig(project.path);
    expect(config).toContain('[mcp_servers.confidence-flags]');
    expect(config).toMatch(/^headers = \{.*"Authorization" = "Bearer tok"/m);
  });

  it('detects a connected server after connecting', async () => {
    using project = createProjectDir('empty');
    using _home = isolateHome(project.path);
    await connectMcpServer({
      serverName: 'confidence-flags',
      projectDir: project.path,
      accessToken: buildTestJwt(),
    });

    const sut = await detectMcpStatuses(project.path);

    expect(sut['confidence-flags']).toBe('connected');
  });

  it.each([
    ['headers', 'auth-expired'],
    ['http_headers', 'connected'],
  ])("reads the stored token only from Grok's headers key (%s)", async (key, expected) => {
    // Arrange
    using project = createProjectDir('empty');
    using _home = isolateHome(project.path);
    const expired = buildTestJwt({ exp: Math.floor(Date.now() / 1000) - 60 });
    mkdirSync(join(project.path, '.grok'));
    writeFileSync(
      join(project.path, '.grok', 'config.toml'),
      `[mcp_servers.confidence-flags]\nurl = "u"\n${key} = { "Authorization" = "Bearer ${expired}" }\n`,
    );

    // Act
    const sut = await detectMcpStatuses(project.path);

    // Assert
    expect(sut['confidence-flags']).toBe(expected);
  });

  it('removes the server on disconnect', async () => {
    using project = createProjectDir('empty');
    using _home = isolateHome(project.path);
    await connectMcpServer({ serverName: 'confidence-flags', projectDir: project.path });

    await disconnectMcpServer({ serverName: 'confidence-flags', projectDir: project.path });

    expect(readGlobalConfig(project.path)).not.toContain('confidence-flags');
  });
});
