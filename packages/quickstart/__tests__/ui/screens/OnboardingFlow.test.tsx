import { describe, it, expect, afterEach, mock, spyOn } from 'bun:test';
import { createConfigDir } from '@spotify-confidence/testing/scaffold';
import { mocked } from '@spotify-confidence/testing/mocks';

const realCrossSpawn = { ...(await import('cross-spawn')) };
mock.module('cross-spawn', () => {
  const actual = realCrossSpawn;
  return { ...actual, default: mock() };
});

const { default: crossSpawn } = await import('cross-spawn');
const {
  act,
  renderApp,
  renderScreen,
  createProjectDir,
  mockNextSpawn,
  createFakeChild,
  ENTER,
  ARROW_DOWN,
  ESCAPE,
  waitFor,
} = await import('../testing-framework/index.js');
const { OnboardProjectScreen } = await import('#ui/screens/onboard-project/index.js');
const { ScreenId } = await import('#ui/lib/session.js');

describe('Onboarding flow', () => {
  afterEach(() => {
    mocked(crossSpawn).mockReset();
  });

  describe('confirmation prompt', () => {
    it('shows confirmation prompt on mount', async () => {
      using _config = createConfigDir();
      using project = createProjectDir();

      using sut = renderApp({
        screen: ScreenId.OnboardProject,
        dir: project.path,
      });

      await waitFor(() => {
        const frame = sut.lastFrame()!;
        expect(frame).toContain('Ready to start?');
        expect(frame).toContain('The wizard will:');
        expect(frame).toContain('add the Confidence SDK');
        expect(frame).toContain('Start onboarding?');
        expect(frame).toContain('Start');
        expect(frame).toContain('Skip');
      });
    });

    it('advances to Done on skip', async () => {
      using _config = createConfigDir();
      using project = createProjectDir();

      using sut = renderApp({
        screen: ScreenId.OnboardProject,
        dir: project.path,
      });

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Start onboarding?');
      });

      await act(() => sut.stdin.write(ARROW_DOWN + ENTER));

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Onboarding skipped');
      });
    });
  });

  describe('when onboarding is confirmed', () => {
    it('shows progress screen after confirming', async () => {
      using _config = createConfigDir();
      using project = createProjectDir();
      mockNextSpawn({ hang: true });

      using sut = renderApp({
        screen: ScreenId.OnboardProject,
        dir: project.path,
      });

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Start onboarding?');
      });

      await act(() => sut.stdin.write(ENTER));

      await waitFor(() => {
        expect(sut.lastFrame()).not.toContain('Start onboarding?');
        expect(sut.lastFrame()).toContain('Setting up your project');
      });
    });

    it('shows status updates from spawned process', async () => {
      using _config = createConfigDir();
      using project = createProjectDir();
      mockNextSpawn({
        lines: ['STATUS: Creating feature flag example...', 'other output without STATUS prefix'],
        hang: true,
      });

      using sut = renderApp({
        screen: ScreenId.OnboardProject,
        dir: project.path,
      });

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Start onboarding?');
      });

      await act(() => sut.stdin.write(ENTER));

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Creating feature flag example');
        expect(sut.lastFrame()).not.toContain('other output without STATUS prefix');
      });
    });

    it('advances to Done after successful onboarding', async () => {
      using _config = createConfigDir();
      using project = createProjectDir();
      mockNextSpawn({
        lines: [
          'STATUS: Installing SDK...',
          'Created confidence.config.ts',
          'Modified src/App.tsx',
        ],
      });

      using sut = renderApp({
        screen: ScreenId.OnboardProject,
        dir: project.path,
      });

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Start onboarding?');
      });

      await act(() => sut.stdin.write(ENTER));

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Confidence is ready');
      });
    });

    it('shows error when process exits with non-zero code', async () => {
      using _config = createConfigDir();
      using project = createProjectDir();
      mockNextSpawn({
        exitCode: 1,
        stderrOutput: 'Something went wrong',
      });

      using sut = renderApp({
        screen: ScreenId.OnboardProject,
        dir: project.path,
      });

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Start onboarding?');
      });

      await act(() => sut.stdin.write(ENTER));

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Something went wrong during onboarding');
        expect(sut.lastFrame()).toContain('Something went wrong');
      });
    });

    it('shows error when process fails to start', async () => {
      using _config = createConfigDir();
      using project = createProjectDir();
      mockNextSpawn({
        error: new Error('spawn claude ENOENT'),
      });

      using sut = renderApp({
        screen: ScreenId.OnboardProject,
        dir: project.path,
      });

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Start onboarding?');
      });

      await act(() => sut.stdin.write(ENTER));

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('spawn claude ENOENT');
      });
    });

    it('advances to Done on cancel from progress screen', async () => {
      using _config = createConfigDir();
      using project = createProjectDir();
      mockNextSpawn({ lines: ['STATUS: Working...'], hang: true });

      using sut = renderApp({
        screen: ScreenId.OnboardProject,
        dir: project.path,
      });

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Start onboarding?');
      });

      await act(() => sut.stdin.write(ENTER));

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('usually takes');
      });

      await act(() => sut.stdin.write(ESCAPE));

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Onboarding skipped');
      });
    });

    it('shows plain time estimate for a single goal', async () => {
      using _config = createConfigDir();
      using project = createProjectDir();
      mockNextSpawn({ hang: true });

      using sut = renderScreen(<OnboardProjectScreen />, {
        screen: ScreenId.OnboardProject,
        dir: project.path,
        goals: ['feature-flags'],
      });

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Start onboarding?');
      });

      await act(() => sut.stdin.write(ENTER));

      await waitFor(() => {
        const frame = sut.lastFrame()!;
        expect(frame).toContain('3–5 min.');
        expect(frame).not.toContain('per feature');
      });
    });

    it('shows per-feature time estimate for multiple goals', async () => {
      using _config = createConfigDir();
      using project = createProjectDir();
      mockNextSpawn({ hang: true });

      using sut = renderScreen(<OnboardProjectScreen />, {
        screen: ScreenId.OnboardProject,
        dir: project.path,
        goals: ['feature-flags', 'session-recordings'],
      });

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Start onboarding?');
      });

      await act(() => sut.stdin.write(ENTER));

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('3–5 min per feature');
      });
    });

    it('shows choose-sdk prompt for empty project', async () => {
      using project = createProjectDir('empty');
      mockNextSpawn({ hang: true });

      using sut = renderApp({
        screen: ScreenId.OnboardProject,
        dir: project.path,
      });

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Start onboarding?');
      });

      await act(() => sut.stdin.write(ENTER));

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Project appears to be empty');
      });
    });
  });

  describe('when the screen is left mid-onboarding', () => {
    it('stops the onboarding agent', async () => {
      // Arrange
      using _config = createConfigDir();
      using project = createProjectDir();
      const child = createFakeChild({ hang: true });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      mocked(crossSpawn).mockImplementationOnce((() => child) as any);
      const sut = renderApp({ screen: ScreenId.OnboardProject, dir: project.path });
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Start onboarding?');
      });
      await act(() => sut.stdin.write(ENTER));
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Setting up your project');
      });

      // Act
      sut.unmount();

      // Assert
      expect(child.kill).toHaveBeenCalled();
    });

    it('stops the simulated run in dry-run mode', async () => {
      // Arrange
      using intervals = trackIntervals();
      using project = createProjectDir();
      const sut = renderApp({ screen: ScreenId.OnboardProject, dir: project.path, dryRun: true });
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Start onboarding?');
      });
      await act(() => sut.stdin.write(ENTER));
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Setting up your project');
      });

      // Act
      sut.unmount();

      // Assert
      expect(intervals.running()).toBe(0);
    });
  });

  describe('IDE-specific sandbox warning', () => {
    it('shows standard warning when IDE is Claude Code', async () => {
      using _config = createConfigDir();
      using project = createProjectDir();

      using sut = renderScreen(<OnboardProjectScreen />, {
        screen: ScreenId.OnboardProject,
        dir: project.path,
        ide: 'claude',
        goals: ['feature-flags'],
      });

      await waitFor(() => {
        const frame = sut.lastFrame()!;
        expect(frame).toContain('run commands, install packages');
        expect(frame).not.toContain('entire file system');
      });
    });

    it('shows elevated warning when IDE is Cursor', async () => {
      using _config = createConfigDir();
      using project = createProjectDir();

      using sut = renderScreen(<OnboardProjectScreen />, {
        screen: ScreenId.OnboardProject,
        dir: project.path,
        ide: 'cursor',
        goals: ['feature-flags'],
      });

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('entire file system');
      });
    });

    it('shows elevated warning when IDE is Codex', async () => {
      using _config = createConfigDir();
      using project = createProjectDir();

      using sut = renderScreen(<OnboardProjectScreen />, {
        screen: ScreenId.OnboardProject,
        dir: project.path,
        ide: 'codex',
        goals: ['feature-flags'],
      });

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('entire file system');
      });
    });
  });

  describe('selected goal display', () => {
    it('shows feature flag steps when goal is feature-flags', async () => {
      using _config = createConfigDir();
      using project = createProjectDir();

      using sut = renderScreen(<OnboardProjectScreen />, {
        screen: ScreenId.OnboardProject,
        dir: project.path,
        goals: ['feature-flags'],
      });

      await waitFor(() => {
        const frame = sut.lastFrame()!;
        expect(frame).toContain('The wizard will:');
        expect(frame).toContain('add the Confidence SDK');
        expect(frame).toContain('create your first feature flag');
      });
    });

    it('shows session recording steps when goal is session-recordings', async () => {
      using _config = createConfigDir();
      using project = createProjectDir();

      using sut = renderScreen(<OnboardProjectScreen />, {
        screen: ScreenId.OnboardProject,
        dir: project.path,
        goals: ['session-recordings'],
      });

      await waitFor(() => {
        const frame = sut.lastFrame()!;
        expect(frame).toContain('add the Confidence SDK');
        expect(frame).toContain('set up session recordings');
        expect(frame).not.toContain('feature flag');
      });
    });

    it('shows combined steps when multiple goals are selected', async () => {
      using _config = createConfigDir();
      using project = createProjectDir();

      using sut = renderScreen(<OnboardProjectScreen />, {
        screen: ScreenId.OnboardProject,
        dir: project.path,
        goals: ['feature-flags', 'session-recordings', 'event-tracking'],
      });

      await waitFor(() => {
        const frame = sut.lastFrame()!;
        expect(frame).toContain('add the Confidence SDK');
        expect(frame).toContain('create your first feature flag');
        expect(frame).toContain('set up session recordings');
        expect(frame).toContain('instrument event tracking');
      });
    });
  });
});

/** Counts the intervals started and not yet cleared while it is in scope. */
function trackIntervals() {
  const running = new Set<unknown>();
  const realSet = globalThis.setInterval;
  const realClear = globalThis.clearInterval;
  const setSpy = spyOn(globalThis, 'setInterval').mockImplementation(((
    ...args: Parameters<typeof setInterval>
  ) => {
    const id = realSet(...args);
    running.add(id);
    return id;
  }) as typeof setInterval);
  const clearSpy = spyOn(globalThis, 'clearInterval').mockImplementation(((
    id?: Parameters<typeof clearInterval>[0],
  ) => {
    running.delete(id);
    realClear(id);
  }) as typeof clearInterval);
  return {
    running: () => running.size,
    [Symbol.dispose]() {
      setSpy.mockRestore();
      clearSpy.mockRestore();
    },
  };
}
