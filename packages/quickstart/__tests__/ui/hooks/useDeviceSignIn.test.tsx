import { Text } from 'ink';
import { AuthCancelledError } from '@spotify-confidence/core';
import { useDeviceSignIn } from '@ui/hooks/useDeviceSignIn.js';
import { act, renderScreen, waitFor } from '../testing-framework/index.js';

function createHarness() {
  let latest!: ReturnType<typeof useDeviceSignIn>;
  function Probe() {
    latest = useDeviceSignIn();
    return <Text>{latest.prompt?.userCode ?? 'none'}</Text>;
  }
  const view = renderScreen(<Probe />);
  return {
    get current() {
      return latest;
    },
    lastFrame: () => view.lastFrame(),
    [Symbol.dispose]() {
      view.unmount();
    },
  };
}

describe('useDeviceSignIn', () => {
  it('aborts an earlier run and keeps the newer prompt when run() overlaps', async () => {
    using sut = createHarness();
    const first = Promise.withResolvers<string>();
    const second = Promise.withResolvers<string>();
    let firstAborted = false;

    const firstPromise = sut.current.run(async ({ signal, onPrompt }) => {
      onPrompt({ verificationUriComplete: 'https://example.test/1', userCode: 'CODE-1' });
      signal.addEventListener('abort', () => {
        firstAborted = true;
      });
      return first.promise;
    });

    await waitFor(() => expect(sut.lastFrame()).toContain('CODE-1'));

    const secondPromise = sut.current.run(async ({ onPrompt }) => {
      onPrompt({ verificationUriComplete: 'https://example.test/2', userCode: 'CODE-2' });
      return second.promise;
    });

    expect(firstAborted).toBe(true);
    await waitFor(() => expect(sut.lastFrame()).toContain('CODE-2'));

    // Rejecting the superseded run must not wipe out the active run's prompt.
    first.reject(new Error('superseded'));
    await expect(firstPromise).rejects.toBeInstanceOf(AuthCancelledError);
    await act(() => Promise.resolve());
    expect(sut.lastFrame()).toContain('CODE-2');

    second.resolve('ok');
    await expect(secondPromise).resolves.toBe('ok');
    await waitFor(() => expect(sut.lastFrame()).toContain('none'));
  });

  it('returns true from cancel() only once per active run', async () => {
    using sut = createHarness();
    const pending = Promise.withResolvers<string>();

    expect(sut.current.cancel()).toBe(false);

    const runPromise = sut.current.run(({ signal }) => {
      signal.addEventListener('abort', () => pending.reject(signal.reason));
      return pending.promise;
    });

    expect(sut.current.cancel()).toBe(true);
    expect(sut.current.cancel()).toBe(false);
    await expect(runPromise).rejects.toBeInstanceOf(AuthCancelledError);
  });
});
