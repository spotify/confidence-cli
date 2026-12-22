import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { AUTH_CALLBACK_PORT, type AuthMode, ENV_VARS } from '@spotify-confidence/shared-kernel';
import { env } from '../../system/env.js';
import { readCredentials, writeCredentials } from '../credentials/index.js';
import { readClaims } from '../jwt.js';
import { AuthCancelledError } from '../errors.js';
import { successPage, errorPage, exchangeErrorPage } from '../callback-pages.js';
import {
  AUTH_CLIENT_ID_SIGNUP,
  AUTH_TIMEOUT_MS,
  WEB_APP_CLIENT_ID as AUTH_CLIENT_ID_LOGIN,
} from './constants.js';
import { authResultFromToken, type AuthResult } from './tokens.js';
import { generatePKCE } from './pkce.js';
import { openBrowser } from '../../system/browser.js';
import { exchangeCode, buildAuthUrl } from './exchange.js';

function persistTokens(accessToken: string, refreshToken?: string, profile?: string): void {
  const { organization } = readClaims(accessToken);
  writeCredentials({ accessToken, refreshToken, organization }, profile);
}

function resolveOrganization(profile?: string): string | undefined {
  const override = env(ENV_VARS.organization);
  if (override) return override;
  return readCredentials(profile)?.organization;
}

/** Runs the browser OAuth flow. Only login tokens are persisted. */
export function authenticate(opts: {
  mode: AuthMode;
  signal?: AbortSignal;
  profile?: string;
  /** Login only: the workspace to sign in to, instead of the remembered one. */
  organization?: string;
  onUrl?: (url: string) => void;
}): Promise<AuthResult> {
  const signup = opts.mode === 'signup';
  const clientId = signup ? AUTH_CLIENT_ID_SIGNUP : AUTH_CLIENT_ID_LOGIN;
  const organization = signup
    ? undefined
    : (opts.organization ?? resolveOrganization(opts.profile));
  const { verifier, challenge } = generatePKCE();
  const redirectUri = `http://localhost:${AUTH_CALLBACK_PORT}/callback`;
  const signal = opts.signal ?? AbortSignal.timeout(AUTH_TIMEOUT_MS);

  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new AuthCancelledError());
      return;
    }

    let retriedWithoutOrganization = false;

    const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      const url = new URL(req.url ?? '/', `http://localhost:${AUTH_CALLBACK_PORT}`);

      if (url.pathname !== '/callback') {
        res.writeHead(404);
        res.end();
        return;
      }

      const code = url.searchParams.get('code');
      const error = url.searchParams.get('error');

      if (error || !code) {
        // A remembered organization can be stale (user removed, org renamed). Auth0's error
        // code for that is not documented as stable, so any failure retries once without it.
        if (organization && !retriedWithoutOrganization) {
          retriedWithoutOrganization = true;
          res.writeHead(302, { Location: buildAuthUrl({ clientId, challenge, redirectUri }) });
          res.end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(errorPage);
        server.close();
        reject(new Error(error ?? 'No authorization code received'));
        return;
      }

      try {
        const data = await exchangeCode({ code, clientId, verifier, redirectUri });
        if (!signup) persistTokens(data.access_token, data.refresh_token, opts.profile);
        const result = authResultFromToken(data.access_token);

        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(successPage);
        server.close();
        resolve(result);
      } catch (err) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(exchangeErrorPage);
        server.close();
        reject(err);
      }
    });

    server.listen(AUTH_CALLBACK_PORT, () => {
      const authUrl = buildAuthUrl({ clientId, challenge, redirectUri, organization, signup });
      opts.onUrl?.(authUrl);
      openBrowser(authUrl);
    });

    signal.addEventListener(
      'abort',
      () => {
        server.close();
        reject(new AuthCancelledError());
      },
      { once: true },
    );

    server.on('error', (err) => {
      reject(
        new Error(`Failed to start auth server on port ${AUTH_CALLBACK_PORT}: ${err.message}`),
      );
    });
  });
}
