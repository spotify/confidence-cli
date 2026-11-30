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
import { mcpUnreachable, server } from '@spotify-confidence/testing';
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

  describe('when connection succeeds', () => {
    it('connects and shows success message', async () => {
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

      await act(() => sut.stdin.write(ENTER));

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Connected successfully');
      });
    }, 10000);
  });

  describe('when connection fails', () => {
    it('shows failure message when all servers fail', async () => {
      server.use(...mcpUnreachable());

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

      await act(() => sut.stdin.write(ENTER));

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('not responding');
      });
    }, 10000);

    it('shows partial failure status', async () => {
      server.use(...mcpUnreachable(['confidence-docs']));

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

      await act(() => sut.stdin.write(ENTER));

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('not responding');
        expect(sut.lastFrame()).not.toContain('Connected successfully');
      });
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
