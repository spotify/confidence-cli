import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import { stubPathCommands } from '@spotify-confidence/testing/scaffold';

const realCore = { ...(await import('@spotify-confidence/core')) };
mock.module('@spotify-confidence/core', () => ({
  ...realCore,
  getConfigValue: mock().mockReturnValue(undefined),
}));

const { renderScreen, waitFor } = await import('../testing-framework/index.js');
const { DoneScreen } = await import('#ui/screens/done/index.js');
const { store } = await import('#ui/store.js');
const { ScreenId } = await import('#ui/lib/session.js');

describe('DoneScreen', () => {
  it('renders skipped message when onboarding did not complete', async () => {
    using sut = renderScreen(<DoneScreen />, { screen: ScreenId.Done });
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Onboarding skipped');
      expect(sut.lastFrame()).toContain(
        'You can always use Confidence AI plugin to run onboarding yourself later.',
      );
    });
  });

  it('shows docs URLs', async () => {
    using sut = renderScreen(<DoneScreen />, { screen: ScreenId.Done });
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('confidence.spotify.com/docs');
      expect(sut.lastFrame()).toContain('app.confidence.spotify.com');
    });
  });

  it('shows only Exit when no IDE is chosen', async () => {
    using sut = renderScreen(<DoneScreen />, { screen: ScreenId.Done });
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Exit');
      expect(sut.lastFrame()).not.toContain('Continue work with');
    });
  });

  it('shows continue option with chosen IDE name', async () => {
    using _path = stubPathCommands('cursor');
    using sut = renderScreen(<DoneScreen />, { screen: ScreenId.Done, ide: 'cursor' });
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Continue work with Cursor');
    });
  });

  it.each([
    ['claude', 'Claude Code'],
    ['cursor', 'Cursor'],
    ['codex', 'Codex'],
  ] as const)('hides the continue option when the %s CLI is not installed', async (ide, name) => {
    using _path = stubPathCommands();
    using sut = renderScreen(<DoneScreen />, { screen: ScreenId.Done, ide });
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Exit');
    });
    expect(sut.lastFrame()).not.toContain(`Continue work with ${name}`);
    expect(sut.lastFrame()).toContain(`To continue in ${name}, install its`);
  });

  describe('when code changes are present', () => {
    let path: Disposable;
    beforeEach(() => {
      path = stubPathCommands('claude');
    });
    afterEach(() => {
      path[Symbol.dispose]();
    });

    it('renders completion message and code changes summary', async () => {
      using sut = renderScreen(<DoneScreen />, { screen: ScreenId.Done });
      store.setOnboardingOutcome('completed');
      store.setCodeChanges(['Added @spotify-confidence/sdk', 'Created confidence.config.ts']);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Confidence is ready');
        expect(sut.lastFrame()).toContain('What we have set up');
        expect(sut.lastFrame()).toContain('confidence.config.ts');
      });
    });

    it('shows continuation hint without plugins', async () => {
      using sut = renderScreen(<DoneScreen />, { screen: ScreenId.Done, ide: 'claude' });
      store.setOnboardingOutcome('completed');
      store.setCodeChanges(['Added @spotify-confidence/sdk']);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Continue working in Claude Code');
      });
    });

    it('shows skills hint when plugins are installed', async () => {
      using sut = renderScreen(<DoneScreen />, {
        screen: ScreenId.Done,
        ide: 'claude',
        plugins: ['claude'],
      });
      store.setOnboardingOutcome('completed');
      store.setCodeChanges(['Added @spotify-confidence/sdk']);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Confidence skills');
        expect(sut.lastFrame()).toContain('slash commands');
      });
    });

    it('includes migration hint when providers are detected', async () => {
      using sut = renderScreen(<DoneScreen />, {
        screen: ScreenId.Done,
        ide: 'claude',
        plugins: ['claude'],
      });
      store.setDetectedProviders([
        { id: 'statsig', name: 'Statsig', skillName: 'migrate-statsig' },
      ]);
      store.setOnboardingOutcome('completed');
      store.setCodeChanges(['Added @spotify-confidence/sdk']);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('/migrate-statsig');
      });
    });

    it('omits migration hint when no providers are detected', async () => {
      using sut = renderScreen(<DoneScreen />, {
        screen: ScreenId.Done,
        ide: 'claude',
        plugins: ['claude'],
      });
      store.setOnboardingOutcome('completed');
      store.setCodeChanges(['Added @spotify-confidence/sdk']);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('slash commands');
        expect(sut.lastFrame()).not.toContain('/migrate-');
      });
    });
  });

  describe('when a report file is generated', () => {
    it('shows report file path', async () => {
      using sut = renderScreen(<DoneScreen />, { screen: ScreenId.Done });
      store.setReportFile('CONFIDENCE_QUICKSTART.md');
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('CONFIDENCE_QUICKSTART.md');
      });
    });
  });
});
