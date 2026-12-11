import {
  act,
  renderScreen,
  renderApp,
  createProjectDir,
  isolateHome,
  prepareAuthTokens,
  ENTER,
  ARROW_DOWN,
  waitFor,
} from '../testing-framework/index.js';
import { ConnectToolsScreen } from '@ui/screens/connect-tools/index.js';
import { execFile } from 'node:child_process';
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

describe('ConnectToolsScreen', () => {
  it('renders title', async () => {
    using project = createProjectDir();
    using _home = isolateHome(project.path);
    using _auth = prepareAuthTokens('none');
    using sut = renderScreen(<ConnectToolsScreen />, {
      screen: ScreenId.ConnectTools,
      dir: project.path,
    });
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Teach your AI Confidence');
    });
  });

  it('shows tool list after detection', async () => {
    using project = createProjectDir();
    using _home = isolateHome(project.path);
    using _auth = prepareAuthTokens('none');
    using sut = renderScreen(<ConnectToolsScreen />, {
      screen: ScreenId.ConnectTools,
      dir: project.path,
    });
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('confidence-flags');
      expect(sut.lastFrame()).toContain('confidence-docs');
    });
  });

  it('shows connect options', async () => {
    using project = createProjectDir();
    using _home = isolateHome(project.path);
    using _auth = prepareAuthTokens('none');
    using sut = renderScreen(<ConnectToolsScreen />, {
      screen: ScreenId.ConnectTools,
      dir: project.path,
    });
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Connect all tools');
    });
  });

  describe('when installing succeeds', () => {
    it('says the tools are installed and how the agent signs in to them', async () => {
      using project = createProjectDir();
      using _home = isolateHome(project.path);
      using _auth = prepareAuthTokens('none');
      using sut = renderScreen(<ConnectToolsScreen />, {
        screen: ScreenId.ConnectTools,
        dir: project.path,
        ide: 'claude',
      });

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Connect all tools');
      });

      await act(() => sut.stdin.write(ENTER));

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Installed.');
        expect(sut.lastFrame()).toContain('/mcp');
      });
    }, 10000);
  });

  describe('when installing fails', () => {
    it('keeps asking instead of reporting success', async () => {
      // Arrange
      vi.mocked(execFile).mockImplementation(((...args: unknown[]) => {
        const callback = args.at(-1) as (err: Error) => void;
        callback(new Error('claude: command failed'));
      }) as unknown as typeof execFile);
      using project = createProjectDir();
      using _home = isolateHome(project.path);
      using _auth = prepareAuthTokens('none');
      using sut = renderScreen(<ConnectToolsScreen />, {
        screen: ScreenId.ConnectTools,
        dir: project.path,
        ide: 'claude',
      });
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Connect all tools');
      });

      // Act
      await act(() => sut.stdin.write(ENTER));

      // Assert
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Connect all tools');
      });
      expect(sut.lastFrame()).not.toContain('Installed.');
    }, 10000);
  });

  describe('when user skips', () => {
    it('shows skip confirmation and auto-advances', async () => {
      using project = createProjectDir();
      using _home = isolateHome(project.path);
      using _auth = prepareAuthTokens('none');
      using sut = renderApp({ screen: ScreenId.ConnectTools, dir: project.path });

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Skip for now');
      });

      await act(() => sut.stdin.write(ARROW_DOWN + ARROW_DOWN + ARROW_DOWN + ENTER));

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Skipped');
      });
    }, 10000);
  });
});
