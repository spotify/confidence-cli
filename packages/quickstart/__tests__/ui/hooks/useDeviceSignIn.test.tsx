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
    // Arrange
    using sut = createHarness();
    const first = Promise.withResolvers<string>();
    const second = Promise.withResolvers<string>();
    let firstAborted = false;
    let firstSettled = false;
    void sut.current
      .run(async ({ signal, onPrompt }) => {
        onPrompt({ verificationUriComplete: 'https://example.test/1', userCode: 'CODE-1' });
        signal.addEventListener('abort', () => {
          firstAborted = true;
        });
        return first.promise;
      })
      .finally(() => {
        firstSettled = true;
      });
    await waitFor(() => expect(sut.lastFrame()).toContain('CODE-1'));

    // Act
    const secondPromise = sut.current.run(async ({ onPrompt }) => {
      onPrompt({ verificationUriComplete: 'https://example.test/2', userCode: 'CODE-2' });
      return second.promise;
    });
    first.reject(new Error('superseded'));
    await act(() => Promise.resolve());

    // Assert
    expect(firstAborted).toBe(true);
    expect(firstSettled).toBe(false);
    expect(sut.lastFrame()).toContain('CODE-2');
    second.resolve('ok');
    await expect(secondPromise).resolves.toBe('ok');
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
