import { describe, it, expect, beforeEach, mock } from 'bun:test';

const mockRunAllChecks = mock();

const realCore = { ...(await import('@spotify-confidence/core')) };
mock.module('@spotify-confidence/core', () => ({
  ...realCore,
  runAllChecks: (...args: unknown[]) => mockRunAllChecks(...args),
  detectInstalledPlugins: mock().mockResolvedValue([]),
}));

const { act, renderScreen, renderApp, ENTER, waitFor } =
  await import('../testing-framework/index.js');
const { SystemCheckScreen } = await import('#ui/screens/system-check/index.js');
const { ScreenId } = await import('#ui/lib/session.js');

describe('SystemCheckScreen', () => {
  beforeEach(() => {
    mockRunAllChecks.mockReset();
    mockRunAllChecks.mockResolvedValue([
      { name: 'Node.js', found: true, version: 'v20.0.0' },
      { name: 'Git', found: true, version: '2.40.0' },
    ]);
  });

  describe('when all checks pass', () => {
    it('shows check results with versions', async () => {
      using sut = renderScreen(<SystemCheckScreen />, { screen: ScreenId.SystemCheck });
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Node.js');
        expect(sut.lastFrame()).toContain('v20.0.0');
        expect(sut.lastFrame()).toContain('Git');
        expect(sut.lastFrame()).toContain('2.40.0');
      });
    });

    it('shows success message', async () => {
      using sut = renderScreen(<SystemCheckScreen />, { screen: ScreenId.SystemCheck });
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('All checks passed');
      });
    });

    it('auto-advances to SelectGoal', async () => {
      using sut = renderApp({ screen: ScreenId.SystemCheck });
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Select the features');
      });
    });
  });

  describe('when a required check fails', () => {
    beforeEach(() => {
      mockRunAllChecks.mockResolvedValue([
        { name: 'Node.js', found: false },
        { name: 'Git', found: true, version: '2.40.0', optional: true },
      ]);
    });

    it('shows error and retry option', async () => {
      using sut = renderScreen(<SystemCheckScreen />, { screen: ScreenId.SystemCheck });
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Some required tools are missing');
        expect(sut.lastFrame()).toContain('Retry');
      });
    });

    it('does not offer to continue', async () => {
      using sut = renderScreen(<SystemCheckScreen />, { screen: ScreenId.SystemCheck });
      await waitFor(() => expect(sut.lastFrame()).toContain('Retry'));
      expect(sut.lastFrame()).not.toContain('Continue without it');
    });

    it('retries checks on Retry and shows success', async () => {
      // Arrange
      mockRunAllChecks
        .mockResolvedValueOnce([{ name: 'Node.js', found: false }])
        .mockResolvedValueOnce([{ name: 'Node.js', found: true, version: 'v20.0.0' }]);
      using sut = renderScreen(<SystemCheckScreen />, { screen: ScreenId.SystemCheck });
      await waitFor(() => expect(sut.lastFrame()).toContain('Retry'));

      // Act
      await act(() => sut.stdin.write(ENTER));

      // Assert
      await waitFor(() => expect(sut.lastFrame()).toContain('All checks passed'));
    });
  });

  describe('when the checks cannot run', () => {
    it('blocks setup and offers to retry', async () => {
      mockRunAllChecks.mockRejectedValue(new Error('spawn failed'));
      using sut = renderScreen(<SystemCheckScreen />, { screen: ScreenId.SystemCheck });
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Some required tools are missing');
        expect(sut.lastFrame()).not.toContain('Continue without it');
      });
    });
  });

  describe('when only an optional check fails', () => {
    beforeEach(() => {
      mockRunAllChecks.mockResolvedValue([
        { name: 'Node.js', found: true, version: 'v20.0.0' },
        {
          name: 'Git',
          found: false,
          optional: true,
          purpose: 'Used to find your project root.',
          installHint: 'brew install git',
        },
      ]);
    });

    it('explains why the tool is used and how to install it', async () => {
      using sut = renderScreen(<SystemCheckScreen />, { screen: ScreenId.SystemCheck });
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('(optional)');
        expect(sut.lastFrame()).toContain('Used to find your project root.');
        expect(sut.lastFrame()).toContain('brew install git');
      });
    });

    it('does not report required tools as missing', async () => {
      using sut = renderScreen(<SystemCheckScreen />, { screen: ScreenId.SystemCheck });
      await waitFor(() => expect(sut.lastFrame()).toContain('Continue without it'));
      expect(sut.lastFrame()).not.toContain('Some required tools are missing');
    });

    it('continues to SelectGoal on Continue', async () => {
      using sut = renderApp({ screen: ScreenId.SystemCheck });
      await waitFor(() => expect(sut.lastFrame()).toContain('Continue without it'));

      await act(() => sut.stdin.write(ENTER));

      await waitFor(() => expect(sut.lastFrame()).toContain('Select the features'));
    });
  });
});
