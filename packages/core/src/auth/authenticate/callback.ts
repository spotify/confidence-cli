import { AUTH_CALLBACK_PORT } from '@spotify-confidence/shared-kernel';

/** How to finish when the browser can't reach this machine's callback. */
export const PASTE_CALLBACK_HINT = `If the browser shows a "can't connect" page for localhost:${AUTH_CALLBACK_PORT} (common over SSH or in a container), copy the full address from its address bar and paste it here.`;

/** Shown when a pasted line is not a callback, such as the Confidence app's URL. */
export const NOT_A_CALLBACK = `That is not the sign-in callback. Paste the address that starts with localhost:${AUTH_CALLBACK_PORT}/callback?code=`;

const CALLBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Reads what a user pasted after the browser failed to reach the local callback:
 * the full `localhost:8084/callback?...` address (with or without a scheme), or the bare code.
 * Returns null for anything else, such as the Confidence app's own URL.
 */
export function parseAuthCallback(input: string): URLSearchParams | null {
  const text = input.trim();
  if (!text) return null;

  if (!text.includes('/') && !text.includes('?') && !text.includes('=')) {
    return new URLSearchParams({ code: text });
  }

  let url: URL;
  try {
    url = new URL(/^https?:\/\//.test(text) ? text : `http://${text}`);
  } catch {
    return null;
  }
  const isCallback =
    CALLBACK_HOSTS.has(url.hostname) &&
    url.port === String(AUTH_CALLBACK_PORT) &&
    url.pathname === '/callback';
  const params = url.searchParams;
  return isCallback && (params.has('code') || params.has('error')) ? params : null;
}
