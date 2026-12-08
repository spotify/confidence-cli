import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import {
  AUTH_CALLBACK_PORT,
  type AuthMode,
  type Region,
  ENV_VARS,
} from '@spotify-confidence/shared-kernel';
import { env } from '../../system/env.js';
import { readCredentials, writeCredentials } from '../credentials/index.js';
import { extractRegion, extractOrganization, extractWorkspace } from '../jwt.js';
import { AuthCancelledError } from '../errors.js';
import { successPage, errorPage, exchangeErrorPage } from '../callback-pages.js';
import {
  AUTH_CLIENT_ID_SIGNUP,
  AUTH_CLIENT_ID_LOGIN,
  AUTH_PASTE_TIMEOUT_MS,
  AUTH_TIMEOUT_MS,
  SESSION_EXPIRED_ERR,
} from './constants.js';
import { generatePKCE } from './pkce.js';
import { canOpenBrowser, openBrowser } from '../../system/browser.js';
import { exchangeCode, refreshTokens, buildAuthUrl, type TokenResponse } from './exchange.js';

export type AuthResult = {
  accessToken: string;
  refreshToken?: string;
  region: Region;
  workspace?: string;
};

function persistTokens(accessToken: string, refreshToken?: string, profile?: string): void {
  const organization = extractOrganization(accessToken);
  writeCredentials({ accessToken, refreshToken, organization }, profile);
}

function toAuthResult(data: TokenResponse): AuthResult {
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    region: extractRegion(data.access_token),
    workspace: extractWorkspace(data.access_token),
  };
}

function resolveOrganization(profile?: string): string | undefined {
  const override = env(ENV_VARS.organization);
  if (override) return override;
  return readCredentials(profile)?.organization;
}

export async function refreshAccessToken(profile?: string): Promise<AuthResult> {
  const creds = readCredentials(profile);
  if (!creds?.refreshToken) {
    throw new Error('No refresh token available', { cause: SESSION_EXPIRED_ERR });
  }

  const data = await refreshTokens({
    clientId: AUTH_CLIENT_ID_LOGIN,
    refreshToken: creds.refreshToken,
  });
  persistTokens(data.access_token, data.refresh_token, profile);
  return toAuthResult(data);
}

type CallbackOutcome =
  | { kind: 'done'; result: AuthResult }
  | { kind: 'failed'; error: unknown; page: string }
  | { kind: 'retry'; authUrl: string };

/**
 * Runs the browser OAuth flow. Only login tokens are persisted.
 *
 * The code arrives on the local callback server, or, with `readPastedCallback`, from the
 * user pasting the callback address: a browser on another machine (SSH, containers)
 * can't reach this machine's localhost. Whichever arrives first completes the login.
 */
export function authenticate(opts: {
  mode: AuthMode;
  signal?: AbortSignal;
  profile?: string;
  /** Login only: the workspace to sign in to, instead of the remembered one. */
  organization?: string;
  /** Defaults to whether a browser can open here and reach the callback. */
  openBrowser?: boolean;
  /** Called with every authorize URL, including the one for a retry without the organization. */
  onUrl?: (url: string) => void;
  /** Resolves with the next pasted callback, already parsed with `parseAuthCallback`. */
  readPastedCallback?: (signal: AbortSignal) => Promise<URLSearchParams>;
}): Promise<AuthResult> {
  const signup = opts.mode === 'signup';
  const clientId = signup ? AUTH_CLIENT_ID_SIGNUP : AUTH_CLIENT_ID_LOGIN;
  const organization = signup
    ? undefined
    : (opts.organization ?? resolveOrganization(opts.profile));
  const { verifier, challenge } = generatePKCE();
  const redirectUri = `http://localhost:${AUTH_CALLBACK_PORT}/callback`;
  const shouldOpenBrowser = opts.openBrowser ?? canOpenBrowser();
  const timeout = opts.readPastedCallback ? AUTH_PASTE_TIMEOUT_MS : AUTH_TIMEOUT_MS;
  const signal = opts.signal ?? AbortSignal.timeout(timeout);

  function showAuthUrl(authUrl: string): void {
    opts.onUrl?.(authUrl);
    if (shouldOpenBrowser) openBrowser(authUrl);
  }

  let retriedWithoutOrganization = false;

  async function handleCallback(params: URLSearchParams): Promise<CallbackOutcome> {
    const code = params.get('code');
    const error = params.get('error');

    if (error || !code) {
      // A remembered organization can be stale (user removed, org renamed). Auth0's error
      // code for that is not documented as stable, so any failure retries once without it.
      if (organization && !retriedWithoutOrganization) {
        retriedWithoutOrganization = true;
        return { kind: 'retry', authUrl: buildAuthUrl({ clientId, challenge, redirectUri }) };
      }
      return {
        kind: 'failed',
        error: new Error(error ?? 'No authorization code received'),
        page: errorPage,
      };
    }

    try {
      const data = await exchangeCode({ code, clientId, verifier, redirectUri });
      if (!signup) persistTokens(data.access_token, data.refresh_token, opts.profile);
      return { kind: 'done', result: toAuthResult(data) };
    } catch (err) {
      return { kind: 'failed', error: err, page: exchangeErrorPage };
    }
  }

  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new AuthCancelledError());
      return;
    }

    const stop = new AbortController();
    const stopSignal = AbortSignal.any([signal, stop.signal]);

    function settle(outcome: Exclude<CallbackOutcome, { kind: 'retry' }>): void {
      if (stop.signal.aborted) return;
      stop.abort();
      server.close();
      if (outcome.kind === 'done') resolve(outcome.result);
      else reject(outcome.error);
    }

    const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      const url = new URL(req.url ?? '/', `http://localhost:${AUTH_CALLBACK_PORT}`);

      if (url.pathname !== '/callback') {
        res.writeHead(404);
        res.end();
        return;
      }

      const outcome = await handleCallback(url.searchParams);
      if (outcome.kind === 'retry') {
        res.writeHead(302, { Location: outcome.authUrl });
        res.end();
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(outcome.kind === 'done' ? successPage : outcome.page);
      settle(outcome);
    });

    async function readPasted(read: (signal: AbortSignal) => Promise<URLSearchParams>) {
      while (!stopSignal.aborted) {
        const outcome = await handleCallback(await read(stopSignal));
        if (outcome.kind === 'retry') showAuthUrl(outcome.authUrl);
        else settle(outcome);
      }
    }

    server.listen(AUTH_CALLBACK_PORT, () => {
      showAuthUrl(buildAuthUrl({ clientId, challenge, redirectUri, organization, signup }));
      if (opts.readPastedCallback) {
        readPasted(opts.readPastedCallback).catch((err: unknown) => {
          if (!stopSignal.aborted) settle({ kind: 'failed', error: err, page: errorPage });
        });
      }
    });

    signal.addEventListener(
      'abort',
      () => {
        stop.abort();
        server.close();
        reject(new AuthCancelledError());
      },
      { once: true, signal: stop.signal },
    );

    server.on('error', (err) => {
      stop.abort();
      reject(
        new Error(`Failed to start auth server on port ${AUTH_CALLBACK_PORT}: ${err.message}`),
      );
    });
  });
}
