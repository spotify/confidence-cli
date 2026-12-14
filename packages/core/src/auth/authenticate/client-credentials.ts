import {
  API_CLIENT_TOKEN_URL,
  ENV_VARS,
  type ApiClientCredentials,
} from '@spotify-confidence/shared-kernel';
import { env } from '../../system/env.js';
import { writeCredentials } from '../credentials/index.js';
import { extractOrganization, extractRegion, extractWorkspace } from '../jwt.js';
import { SESSION_EXPIRED_ERR } from './constants.js';
import type { AuthResult } from './tokens.js';

type ApiClientTokenResponse = {
  accessToken?: string;
  access_token?: string;
  expiresIn?: string | number;
  expires_in?: string | number;
};

type ErrorBody = {
  message?: string;
  error_description?: string;
};

function iamTokenUrl(): string {
  return env(ENV_VARS.iamTokenUrl, API_CLIENT_TOKEN_URL);
}

/** Reads `CONFIDENCE_CLIENT_ID` and `CONFIDENCE_CLIENT_SECRET` when both are set. */
export function envClientCredentials(): ApiClientCredentials | undefined {
  const clientId = env(ENV_VARS.clientId);
  const clientSecret = env(ENV_VARS.clientSecret);
  if (!clientId || !clientSecret) return undefined;
  return { clientId, clientSecret };
}

/** Exchanges a Confidence IAM API client's credentials for a short-lived JWT access token. */
export async function exchangeClientCredentials(
  opts: ApiClientCredentials & { signal?: AbortSignal },
): Promise<AuthResult> {
  const res = await fetch(iamTokenUrl(), {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grantType: 'client_credentials',
      clientId: opts.clientId,
      clientSecret: opts.clientSecret,
    }),
    signal: opts.signal,
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as ErrorBody;
    const detail = body.message ?? body.error_description ?? res.statusText;
    const isRejected = res.status === 400 || res.status === 401 || res.status === 403;
    throw new Error(
      `API client authentication failed (${res.status}): ${detail}`,
      isRejected ? { cause: SESSION_EXPIRED_ERR } : undefined,
    );
  }

  const data = (await res.json()) as ApiClientTokenResponse;
  const accessToken = data.accessToken ?? data.access_token;
  if (!accessToken) {
    throw new Error('API client authentication response did not include an access token');
  }

  return {
    accessToken,
    region: extractRegion(accessToken),
    workspace: extractWorkspace(accessToken),
  };
}

/** Exchanges API client credentials and persists both the token and the client credentials. */
export async function authenticateWithClientCredentials(
  opts: ApiClientCredentials & { profile?: string; signal?: AbortSignal },
): Promise<AuthResult> {
  const result = await exchangeClientCredentials(opts);
  writeCredentials(
    {
      accessToken: result.accessToken,
      organization: extractOrganization(result.accessToken),
      apiClient: { clientId: opts.clientId, clientSecret: opts.clientSecret },
    },
    opts.profile,
  );
  return result;
}
