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
  it('renders title', async () => {
    using sut = renderScreen(<SelectFrameworkScreen />, { screen: ScreenId.SelectFramework });
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Select Framework');
    });
  });

  it('shows SDK options', async () => {
    using sut = renderScreen(<SelectFrameworkScreen />, { screen: ScreenId.SelectFramework });
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('React');
      expect(sut.lastFrame()).toContain('TypeScript');
    });
  });

  it('shows current framework when already set', async () => {
    using project = createProjectDir();
    using sut = renderApp({ dir: project.path });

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

  it('selects a different framework', async () => {
    using sut = renderApp({ screen: ScreenId.SelectFramework });

    await act(() => sut.stdin.write(ARROW_DOWN + ENTER));

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Confidence Quickstart');
    });
  });

  it('navigates back on Escape', async () => {
    using sut = renderApp({ screen: ScreenId.SelectFramework });

    await act(() => sut.stdin.write(ESCAPE));

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Confidence Quickstart');
    });
  });
});
