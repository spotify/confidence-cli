import { describe, it, expect } from 'bun:test';
import {
  act,
  renderScreen,
  renderApp,
  createProjectDir,
  ENTER,
  ARROW_DOWN,
  ESCAPE,
  waitFor,
} from '../testing-framework/index.js';
import { SelectFrameworkScreen } from '#ui/screens/select-framework/index.js';
import { ScreenId } from '#ui/lib/session.js';

describe('SelectFrameworkScreen', () => {
  it('shows SDK options', async () => {
    using sut = renderScreen(<SelectFrameworkScreen />, { screen: ScreenId.SelectFramework });
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Select Framework');
      expect(sut.lastFrame()).toContain('React');
      expect(sut.lastFrame()).toContain('TypeScript');
    });
  });

  it('shows current framework when already set', async () => {
    using project = createProjectDir();
    using sut = renderApp({ dir: project.path });
    await waitFor(() => expect(sut.lastFrame()).toContain('Change framework'));

    await act(() => sut.stdin.write(ARROW_DOWN + ENTER));

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Currently: React');
    });
  });

  it('sets framework on selection and navigates back', async () => {
    using sut = renderApp({ screen: ScreenId.SelectFramework });

    await act(() => sut.stdin.write(ENTER));

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Confidence Quickstart');
      expect(sut.lastFrame()).toContain('React');
    });
  });

  it('checks the selected Swift SDK instead of requiring Node for the detected React app', async () => {
    using project = createProjectDir();
    using sut = renderApp({ dir: project.path });
    await waitFor(() => expect(sut.lastFrame()).toContain('Change framework'));

    await act(() => sut.stdin.write(ARROW_DOWN + ENTER));
    await waitFor(() => expect(sut.lastFrame()).toContain('Currently: React'));
    await act(() => sut.stdin.write(ARROW_DOWN.repeat(3) + ENTER));
    await waitFor(() => expect(sut.lastFrame()).toContain('Start setup'));
    await act(() => sut.stdin.write(ENTER));

    await waitFor(() => expect(sut.lastFrame()).toContain('Continue without it'));
    expect(sut.lastFrame()).toContain('Git (optional)');
    expect(sut.lastFrame()).not.toContain('Node.js');
  });

  it('navigates back on Escape', async () => {
    using sut = renderApp({ screen: ScreenId.SelectFramework });

    await act(() => sut.stdin.write(ESCAPE));

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Confidence Quickstart');
    });
  });
});
