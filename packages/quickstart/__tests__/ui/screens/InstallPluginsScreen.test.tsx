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
import { createConfigDir } from '@spotify-confidence/testing/scaffold';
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
    using sut = renderScreen(<InstallPluginsScreen />, { screen: ScreenId.InstallPlugins });
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Claude Code');
      expect(sut.lastFrame()).toContain('Cursor');
      expect(sut.lastFrame()).toContain('Codex');
    });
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
      const cursorPos = frame.lastIndexOf('Cursor');
      expect(codexPos).toBeGreaterThan(-1);
      expect(cursorPos).toBeGreaterThan(-1);
      expect(codexPos).toBeLessThan(cursorPos);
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
