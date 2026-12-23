import { useRef, useState } from 'react';
import { AuthCancelledError } from '@spotify-confidence/core';
import type { DevicePrompt, DeviceSignInOptions } from '../lib/effects/types.js';
import { useUnmountSignal, whileMounted } from './useUnmountSignal.js';

/**
 * Runs a device sign-in step and shows its link and code while it waits. `cancel()` makes it reject
 * with `AuthCancelledError`, even if it finished meanwhile; leaving the screen drops it.
 */
export function useDeviceSignIn() {
  const unmounted = useUnmountSignal();
  const [prompt, setPrompt] = useState<DevicePrompt | null>(null);
  const running = useRef<AbortController | null>(null);

  async function run<T>(signIn: (opts: DeviceSignInOptions) => Promise<T>): Promise<T> {
    const { signal: cancelled } = (running.current = new AbortController());
    const signal = AbortSignal.any([cancelled, unmounted]);
    try {
      const result = await whileMounted(unmounted, signIn({ signal, onPrompt: setPrompt }));
      cancelled.throwIfAborted();
      return result;
    } catch (err) {
      throw cancelled.aborted ? new AuthCancelledError() : err;
    } finally {
      setPrompt(null);
    }
  }

  return { prompt, run, cancel: () => running.current?.abort(), unmounted };
}
