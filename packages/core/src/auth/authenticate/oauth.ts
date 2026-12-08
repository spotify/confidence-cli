import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import {
  AUTH_CALLBACK_PORT,
  type AuthMode,
  type Region,
  ENV_VARS,
  isDefined,
} from '@spotify-confidence/shared-kernel';
import { env } from '../../system/env.js';
import { readCredentials, writeCredentials } from '../credentials/index.js';
import { extractRegion, extractOrganization, extractWorkspace } from '../jwt.js';
import { AuthCancelledError } from '../errors.js';
import { successPage, errorPage, exchangeErrorPage } from '../callback-pages.js';
import {
  AUTH_CLIENT_ID_SIGNUP,
  AUTH_CLIENT_ID_LOGIN,
  AUTH_TIMEOUT_MS,
  SESSION_EXPIRED_ERR,
} from './constants.js';
import { generatePKCE } from './pkce.js';
import { CODE_NOT_ACCEPTED, NOT_A_CALLBACK, REDIRECT_URI, parseAuthCallback } from './callback.js';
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

const PAGES = {
  done: successPage,
  failed: errorPage,
  'exchange-failed': exchangeErrorPage,
} as const;

type CallbackOutcome =
  | { kind: 'done'; result: AuthResult }
  | { kind: 'failed'; error: unknown }
  /** The sign-in service refused the code: mistyped, stale or already used. */
  | { kind: 'exchange-failed'; error: unknown }
  | { kind: 'retry'; authUrl: string };

export type PasteResult = { accepted: true } | { accepted: false; reason: string };

export type AuthSession = {
  result: Promise<AuthResult>;
  /**
   * Hands over what the user pasted: the callback address or the bare code. For when the
   * browser runs on another machine (SSH, containers) and can't reach this one's localhost.
   */
  paste: (text: string) => Promise<PasteResult>;
};

export type AuthOptions = {
  mode: AuthMode;
  /** Cancels the login. The flow also times out on its own after `AUTH_TIMEOUT_MS`. */
  signal?: AbortSignal;
  profile?: string;
  /** Login only: the workspace to sign in to, instead of the remembered one. */
  organization?: string;
  /** Defaults to whether a browser can open here and reach the callback. */
  openBrowser?: boolean;
  /** Called with every authorize URL, including the one for a retry without the organization. */
  onUrl?: (url: string) => void;
};

/**
 * Starts the browser OAuth flow. Only login tokens are persisted. The code arrives on the
 * local callback server or through `paste`; whichever comes first completes the login.
 */
export function startAuthentication(opts: AuthOptions): AuthSession {
  const signup = opts.mode === 'signup';
  const clientId = signup ? AUTH_CLIENT_ID_SIGNUP : AUTH_CLIENT_ID_LOGIN;
  const organization = signup
    ? undefined
    : (opts.organization ?? resolveOrganization(opts.profile));
  const { verifier, challenge } = generatePKCE();
  const shouldOpenBrowser = opts.openBrowser ?? canOpenBrowser();
  const signal = AbortSignal.any(
    [opts.signal, AbortSignal.timeout(AUTH_TIMEOUT_MS)].filter(isDefined),
  );
  const { promise: result, resolve, reject } = Promise.withResolvers<AuthResult>();
  const done = new AbortController();
  let retriedWithoutOrganization = false;
  let claimed = false;

  function showAuthUrl(authUrl: string): void {
    opts.onUrl?.(authUrl);
    if (shouldOpenBrowser) openBrowser(authUrl);
  }

  function settle(outcome: Exclude<CallbackOutcome, { kind: 'retry' }>): void {
    if (done.signal.aborted) return;
    done.abort();
    server.close();
    if (outcome.kind === 'done') resolve(outcome.result);
    else reject(outcome.error);
  }

  async function handleCallback(params: URLSearchParams): Promise<CallbackOutcome> {
    const code = params.get('code');
    const error = params.get('error');

    if (error || !code) {
      // A remembered organization can be stale (user removed, org renamed). Auth0's error
      // code for that is not documented as stable, so any failure retries once without it.
      if (organization && !retriedWithoutOrganization) {
        retriedWithoutOrganization = true;
        return {
          kind: 'retry',
          authUrl: buildAuthUrl({ clientId, challenge, redirectUri: REDIRECT_URI }),
        };
      }
      return { kind: 'failed', error: new Error(error ?? 'No authorization code received') };
    }

    try {
      const data = await exchangeCode({ code, clientId, verifier, redirectUri: REDIRECT_URI });
      // A paste and the local callback can race; only the first exchange to finish counts.
      if (claimed) return { kind: 'failed', error: new AuthCancelledError() };
      claimed = true;
      if (!signup) persistTokens(data.access_token, data.refresh_token, opts.profile);
      return { kind: 'done', result: toAuthResult(data) };
    } catch (err) {
      return { kind: 'exchange-failed', error: err };
    }
  }

  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', REDIRECT_URI);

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
    res.end(PAGES[outcome.kind]);
    settle(outcome);
  });

  async function paste(text: string): Promise<PasteResult> {
    if (done.signal.aborted) return { accepted: true };
    const params = parseAuthCallback(text);
    if (!params) return { accepted: false, reason: NOT_A_CALLBACK };
    const outcome = await handleCallback(params);
    if (outcome.kind === 'retry') {
      showAuthUrl(outcome.authUrl);
      return { accepted: true };
    }
    if (outcome.kind === 'exchange-failed') {
      return { accepted: false, reason: CODE_NOT_ACCEPTED };
    }
    settle(outcome);
    return { accepted: true };
  }

  if (signal.aborted) {
    reject(new AuthCancelledError());
    return { result, paste };
  }

  signal.addEventListener(
    'abort',
    () => {
      done.abort();
      server.close();
      reject(new AuthCancelledError());
    },
    { once: true, signal: done.signal },
  );

  server.on('error', (err) => {
    done.abort();
    reject(new Error(`Failed to start auth server on port ${AUTH_CALLBACK_PORT}: ${err.message}`));
  });

  server.listen(AUTH_CALLBACK_PORT, () => {
    showAuthUrl(
      buildAuthUrl({ clientId, challenge, redirectUri: REDIRECT_URI, organization, signup }),
    );
  });

  return { result, paste };
}

export function authenticate(opts: AuthOptions): Promise<AuthResult> {
  return startAuthentication(opts).result;
}
