import {
  renderScreen,
  renderApp,
  createProjectDir,
  act,
  ENTER,
  ARROW_DOWN,
  waitFor,
} from '../testing-framework/index.js';
import type { IdeId } from '@spotify-confidence/shared-kernel';
import { createConfigDir, stubPathCommands } from '@spotify-confidence/testing/scaffold';
import { InstallPluginsScreen } from '@ui/screens/install-plugins/index.js';
import { ScreenId } from '@ui/lib/session.js';

vi.mock('@spotify-confidence/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@spotify-confidence/core')>();
  return {
    ...actual,
    detectInstalledPlugins: vi.fn().mockResolvedValue([]),
    getIntegration: (id: IdeId) => ({
      ...actual.getIntegration(id),
      prepare: vi.fn().mockResolvedValue(undefined),
    }),
    installPlugin: vi.fn().mockResolvedValue(undefined),
    updatePlugin: vi.fn().mockResolvedValue(undefined),
  };
});

describe('InstallPluginsScreen', () => {
  it('renders title', async () => {
    using _config = createConfigDir();
    using sut = renderScreen(<InstallPluginsScreen />, { screen: ScreenId.InstallPlugins });
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Select agent to set up');
    });
  });

  it('shows IDE selection when no plugins detected', async () => {
    using _config = createConfigDir();
    using _path = stubPathCommands();
    using sut = renderScreen(<InstallPluginsScreen />, { screen: ScreenId.InstallPlugins });
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Claude Code');
      expect(sut.lastFrame()).toContain('Codex');
      expect(sut.lastFrame()).toContain('Grok Build');
    });
    expect(sut.lastFrame()).not.toContain('Cursor');
  });

  it('still offers Cursor to people who only have its CLI installed', async () => {
    using _config = createConfigDir();
    using _path = stubPathCommands('cursor');
    using sut = renderScreen(<InstallPluginsScreen />, { screen: ScreenId.InstallPlugins });
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Cursor (now Grok Build)');
    });
  });

  it('keeps offering Cursor when its Confidence plugin is detected', async () => {
    using _config = createConfigDir();
    using _path = stubPathCommands('cursor', 'grok');
    const { detectInstalledPlugins } = await import('@spotify-confidence/core');
    vi.mocked(detectInstalledPlugins).mockResolvedValueOnce(['cursor']);

    using sut = renderScreen(<InstallPluginsScreen />, { screen: ScreenId.InstallPlugins });

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Continue with Cursor');
    });
  });

  it('hides Cursor once the Grok Build CLI is installed', async () => {
    using _config = createConfigDir();
    using _path = stubPathCommands('cursor', 'grok');
    using sut = renderScreen(<InstallPluginsScreen />, { screen: ScreenId.InstallPlugins });
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Grok Build');
    });
    expect(sut.lastFrame()).not.toContain('Cursor');
  });

  it('shows file system access warning during IDE selection', async () => {
    using _config = createConfigDir();
    using sut = renderScreen(<InstallPluginsScreen />, { screen: ScreenId.InstallPlugins });
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('full file system access');
    });
  });

  it('installs plugin and shows success', async () => {
    using _config = createConfigDir();
    using project = createProjectDir();
    using sut = renderScreen(<InstallPluginsScreen />, {
      screen: ScreenId.InstallPlugins,
      dir: project.path,
    });

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Claude Code');
    });

    await act(() => sut.stdin.write(ARROW_DOWN + ENTER));

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Plugin set up successfully');
    });
  });

  it('auto-advances after install', async () => {
    using _config = createConfigDir();
    using project = createProjectDir();
    using sut = renderApp({ screen: ScreenId.InstallPlugins, dir: project.path });

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Claude Code');
    });

    await act(() => sut.stdin.write(ARROW_DOWN + ENTER));

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Teach your AI Confidence');
    });
  });

  it('shows continue option when plugins already installed', async () => {
    using _config = createConfigDir();
    const { detectInstalledPlugins } = await import('@spotify-confidence/core');
    vi.mocked(detectInstalledPlugins).mockResolvedValueOnce(['claude']);

    using sut = renderApp({ screen: ScreenId.InstallPlugins });

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Confidence plugin detected for Claude Code');
      expect(sut.lastFrame()).toContain('Continue with Claude Code');
    });

    await act(() => sut.stdin.write(ENTER));

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Teach your AI Confidence');
    });
  });

  it('sorts detected IDEs above non-detected ones', async () => {
    using _config = createConfigDir();
    const { detectInstalledPlugins } = await import('@spotify-confidence/core');
    vi.mocked(detectInstalledPlugins).mockResolvedValueOnce(['claude', 'codex']);

    using sut = renderScreen(<InstallPluginsScreen />, { screen: ScreenId.InstallPlugins });

    await waitFor(() => {
      const frame = sut.lastFrame()!;
      const codexPos = frame.lastIndexOf('Codex');
      const grokPos = frame.lastIndexOf('Grok Build');
      expect(codexPos).toBeGreaterThan(-1);
      expect(grokPos).toBeGreaterThan(-1);
      expect(codexPos).toBeLessThan(grokPos);
    });
  });

  it('auto-selects IDE from config and advances without user input', async () => {
    using _config = createConfigDir({ ide: 'cursor' });
    using project = createProjectDir();
    using sut = renderApp({ screen: ScreenId.InstallPlugins, dir: project.path });

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Teach your AI Confidence');
    });
  });

  it('saves IDE selection to config', async () => {
    using config = createConfigDir();
    using project = createProjectDir();
    using sut = renderScreen(<InstallPluginsScreen />, {
      screen: ScreenId.InstallPlugins,
      dir: project.path,
    });

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Claude Code');
    });

    await act(() => sut.stdin.write(ENTER));

    await waitFor(() => {
      expect(config.readConfig()).toEqual(expect.objectContaining({ ide: 'claude' }));
    });
  });

  it('shows error and retry option on install failure', async () => {
    using _config = createConfigDir();
    const { installPlugin } = await import('@spotify-confidence/core');
    vi.mocked(installPlugin).mockRejectedValueOnce(new Error('Installation failed'));

    using project = createProjectDir();
    using sut = renderScreen(<InstallPluginsScreen />, {
      screen: ScreenId.InstallPlugins,
      dir: project.path,
    });

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Claude Code');
    });

    await act(() => sut.stdin.write(ARROW_DOWN + ENTER));

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Failed to install');
      expect(sut.lastFrame()).toContain('Retry');
    });
  });
});
