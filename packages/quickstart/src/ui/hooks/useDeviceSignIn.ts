import { useRef, useState } from 'react';
import { AuthCancelledError } from '@spotify-confidence/core';
import type { DevicePrompt, DeviceSignInOptions } from '../lib/effects/types.js';
import { useUnmountSignal, whileMounted } from './useUnmountSignal.js';

/**
 * Runs a device sign-in step and shows its link and code while it waits. `cancel()` makes a
 * running step reject with `AuthCancelledError`. Leaving the screen or starting another run aborts
 * it, and its promise then never settles, so only the latest run's caller hears back.
 */
export function useDeviceSignIn() {
  const unmounted = useUnmountSignal();
  const [prompt, setPrompt] = useState<DevicePrompt | null>(null);
  const running = useRef<AbortController | null>(null);
  const latest = useRef<AbortController | null>(null);

  function run<T>(signIn: (opts: DeviceSignInOptions) => Promise<T>): Promise<T> {
    latest.current?.abort();
    const current = new AbortController();
    latest.current = current;
    return whileMounted(AbortSignal.any([current.signal, unmounted]), attempt(signIn));
  }

  async function attempt<T>(signIn: (opts: DeviceSignInOptions) => Promise<T>): Promise<T> {
    running.current?.abort();
    const cancel = new AbortController();
    running.current = cancel;
    const signal = AbortSignal.any([cancel.signal, unmounted]);
    try {
      return await signIn({
        signal,
        onPrompt: (auth) => {
          if (!signal.aborted && running.current === cancel) setPrompt(auth);
        },
      });
    } catch (err) {
      throw cancel.signal.aborted ? new AuthCancelledError() : err;
    } finally {
      if (running.current === cancel) {
        running.current = null;
        if (!unmounted.aborted) setPrompt(null);
      }
    }
  }

  function cancel(): boolean {
    const current = running.current;
    if (!current || current.signal.aborted) return false;
    current.abort();
    return true;
  }

  return { prompt, run, cancel, unmounted };
}
