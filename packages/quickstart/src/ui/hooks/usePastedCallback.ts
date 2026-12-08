import { useCallback, useRef, useState } from 'react';
import { NOT_A_CALLBACK, parseAuthCallback } from '@spotify-confidence/core';

export type PastedCallback = {
  /** The sign-in URL of the login in progress, once known. */
  authUrl: string | null;
  /** Why the last paste was rejected. */
  error: string | null;
  /** Bumps on every rejected paste, so an input can remount empty. */
  attempt: number;
  /** Pass to `effects.auth.login`. */
  loginOptions: {
    onUrl: (url: string) => void;
    readPastedCallback: (signal: AbortSignal) => Promise<URLSearchParams>;
  };
  submit: (text: string) => void;
  reset: () => void;
};

/**
 * Lets the user finish a browser login by pasting the callback address, for when the
 * browser runs on another machine (SSH, containers) and can't reach this one's localhost.
 */
export function usePastedCallback(): PastedCallback {
  const [authUrl, setAuthUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const waiting = useRef<((params: URLSearchParams) => void) | null>(null);

  const readPastedCallback = useCallback(function readPastedCallback(signal: AbortSignal) {
    return new Promise<URLSearchParams>((resolve) => {
      waiting.current = resolve;
      signal.addEventListener(
        'abort',
        () => {
          if (waiting.current === resolve) waiting.current = null;
        },
        { once: true },
      );
    });
  }, []);

  function submit(text: string) {
    const params = parseAuthCallback(text);
    if (!params) {
      setError(NOT_A_CALLBACK);
      setAttempt((n) => n + 1);
      return;
    }
    setError(null);
    waiting.current?.(params);
    waiting.current = null;
  }

  const reset = useCallback(function reset() {
    setAuthUrl(null);
    setError(null);
  }, []);

  return {
    authUrl,
    error,
    attempt,
    loginOptions: { onUrl: setAuthUrl, readPastedCallback },
    submit,
    reset,
  };
}
