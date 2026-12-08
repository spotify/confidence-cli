import { useRef, useState } from 'react';
import type { AuthMode, AuthState } from '@spotify-confidence/shared-kernel';
import type { PasteResult } from '@spotify-confidence/core';
import { useWizardEffects } from './useWizardEffects.js';

export type BrowserLogin = {
  /** The sign-in URL of the login in progress. */
  authUrl: string | null;
  /** Why the last paste was rejected. */
  pasteError: string | null;
  /** Changes on every rejected paste, so the input can remount empty. */
  pasteAttempt: number;
  start: (opts: {
    mode: AuthMode;
    organization?: string;
    signal: AbortSignal;
  }) => Promise<AuthState>;
  paste: (text: string) => Promise<void>;
};

/** Runs a browser login that can also finish with a pasted callback address. */
export function useBrowserLogin(): BrowserLogin {
  const effects = useWizardEffects();
  const [authUrl, setAuthUrl] = useState<string | null>(null);
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [pasteAttempt, setPasteAttempt] = useState(0);
  const pasteRef = useRef<((text: string) => Promise<PasteResult>) | null>(null);

  function start(opts: { mode: AuthMode; organization?: string; signal: AbortSignal }) {
    setAuthUrl(null);
    setPasteError(null);
    const session = effects.auth.startLogin({ ...opts, onUrl: setAuthUrl });
    pasteRef.current = session.paste;
    return session.result;
  }

  async function paste(text: string) {
    const pasted = await pasteRef.current?.(text);
    if (!pasted || pasted.accepted) {
      setPasteError(null);
      return;
    }
    setPasteError(pasted.reason);
    setPasteAttempt((n) => n + 1);
  }

  return { authUrl, pasteError, pasteAttempt, start, paste };
}
