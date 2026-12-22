import { useRef, useState } from 'react';
import { AuthCancelledError } from '@spotify-confidence/core';
import type { DevicePrompt } from '../lib/effects/types.js';
import { useUnmountSignal } from './useUnmountSignal.js';

export type DeviceSignInOptions = {
  signal: AbortSignal;
  onPrompt: (auth: DevicePrompt) => void;
};

/**
 * Runs a device sign-in step and shows its link and code while it waits. `cancel()` makes a
 * running step reject with `AuthCancelledError`; leaving the screen aborts it too.
 */
export function useDeviceSignIn() {
  const unmounted = useUnmountSignal();
  const [prompt, setPrompt] = useState<DevicePrompt | null>(null);
  const running = useRef<AbortController | null>(null);

  async function run<T>(signIn: (opts: DeviceSignInOptions) => Promise<T>): Promise<T> {
    running.current?.abort();
    const cancel = new AbortController();
    running.current = cancel;
    const signal = AbortSignal.any([cancel.signal, unmounted]);
    try {
      const result = await signIn({
        signal,
        onPrompt: (auth) => {
          if (!signal.aborted && running.current === cancel) setPrompt(auth);
        },
      });
      return result;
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
