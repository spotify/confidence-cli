import {
  renderScreen,
  createProjectDir,
  isolateHome,
  prepareAuthTokens,
  waitFor,
} from '../testing-framework/index.js';
import { ConnectToolsScreen } from '@ui/screens/connect-tools/index.js';
import { persistMcpPreference, clearMcpPreference } from '@spotify-confidence/core';
import type { IdeId } from '@spotify-confidence/shared-kernel';
import { mcpServerUrl } from '@spotify-confidence/testing';
import {
  writeClaudeGlobalConfig,
  writeCursorMcpConfig,
  writeCodexConfig,
} from '@spotify-confidence/testing/scaffold';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ScreenId } from '@ui/lib/session.js';

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return {
    ...actual,
    execFile: vi.fn((...args: unknown[]) => {
      const callback = args.at(-1) as (err: null, out: { stdout: string; stderr: string }) => void;
      callback(null, { stdout: '', stderr: '' });
    }),
  };
});
vi.mock('cross-spawn', () => ({ default: vi.fn() }));

type IntegrationTestCase = {
  ide: IdeId;
};

describe('ConnectToolsScreen', () => {
  describe('when servers were installed without a token', () => {
    it('reports them as installed and moves on', async () => {
      using project = createProjectDir();
      using _mcp = seedMcpRegistration(project.path);
      using _auth = prepareAuthTokens('none');

      using sut = renderScreen(<ConnectToolsScreen />, {
        screen: ScreenId.ConnectTools,
        dir: project.path,
        ide: 'cursor',
      });

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('All tools are installed');
      });
    }, 10000);
  });

  describe('when an older CLI installed the servers with a fixed token', () => {
    it.each<IntegrationTestCase>([{ ide: 'claude' }, { ide: 'cursor' }, { ide: 'codex' }])(
      'replaces them for $ide without asking, and with no Confidence login',
      async ({ ide }) => {
        // Arrange
        using project = createProjectDir();
        using _mcp = seedMcpRegistration(project.path, { token: 'old-token' });
        using _auth = prepareAuthTokens('none');

        // Act
        using sut = renderScreen(<ConnectToolsScreen />, {
          screen: ScreenId.ConnectTools,
          dir: project.path,
          ide,
        });

        // Assert
        await waitFor(() => {
          expect(sut.lastFrame()).toContain('Installed.');
        });
      },
      10000,
    );

    it('removes the token from the config', async () => {
      // Arrange
      using project = createProjectDir();
      using _mcp = seedMcpRegistration(project.path, { token: 'old-token' });
      using _auth = prepareAuthTokens('none');

      // Act
      using sut = renderScreen(<ConnectToolsScreen />, {
        screen: ScreenId.ConnectTools,
        dir: project.path,
        ide: 'cursor',
      });
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Installed.');
      });

      // Assert
      const config = readFileSync(join(project.path, '.cursor', 'mcp.json'), 'utf-8');
      expect(config).not.toContain('old-token');
    }, 10000);
  });

  describe('when the user chose to connect on an earlier run', () => {
    it('installs the missing servers without asking', async () => {
      using project = createProjectDir();
      using _home = isolateHome(project.path);
      using _auth = prepareAuthTokens('none');
      using _pref = createMcpPreference('connected');

      using sut = renderScreen(<ConnectToolsScreen />, {
        screen: ScreenId.ConnectTools,
        dir: project.path,
        ide: 'cursor',
      });

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Installed.');
      });
    }, 10000);
  });
});

type SeedMcpOpts = {
  token?: string;
};

function seedMcpRegistration(projectDir: string, opts?: SeedMcpOpts) {
  const home = isolateHome(projectDir);

  const headers = opts?.token ? { Authorization: `Bearer ${opts.token}` } : undefined;
  const servers = {
    'confidence-flags': { type: 'http', url: mcpServerUrl('confidence-flags'), headers },
    'confidence-docs': { type: 'http', url: mcpServerUrl('confidence-docs'), headers },
  };
  const codexHeaders = opts?.token
    ? `\nhttp_headers = { "Authorization" = "Bearer ${opts.token}" }`
    : '';

  writeClaudeGlobalConfig(projectDir, projectDir, servers);
  writeCursorMcpConfig(projectDir, { mcpServers: servers });
  writeCodexConfig(
    projectDir,
    `[mcp_servers.confidence-flags]\nurl = "${mcpServerUrl('confidence-flags')}"${codexHeaders}\n\n[mcp_servers.confidence-docs]\nurl = "${mcpServerUrl('confidence-docs')}"${codexHeaders}\n`,
  );

  return {
    [Symbol.dispose]() {
      home[Symbol.dispose]();
    },
  };
}

function createMcpPreference(value: 'connected' | 'skipped') {
  persistMcpPreference(value);

  return {
    [Symbol.dispose]() {
      clearMcpPreference();
    },
  };
}
