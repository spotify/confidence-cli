import { ENV_VARS } from '@spotify-confidence/shared-kernel';
import { env } from '../../system/env.js';
import { decodeJwtPayload, isValidToken } from '../jwt.js';
import { readCredentials } from './store.js';

export type StoredToken = {
  token: string | null;
  /** A well-formed token exists but has expired, so a refresh may renew it. */
  expired: boolean;
};

function loadPersistedToken(profile?: string): string | null {
  const envToken = env(ENV_VARS.token);
  if (envToken) return envToken;

  const creds = readCredentials(profile);
  return creds?.accessToken ?? null;
}

/** Loads the persisted (or `CONFIDENCE_TOKEN`) access token, never refreshing it. */
export function loadValidToken(profile?: string): StoredToken {
  const token = loadPersistedToken(profile);
  if (!token) return { token: null, expired: false };
  if (isValidToken(token)) return { token, expired: false };

  try {
    decodeJwtPayload(token);
    return { token: null, expired: true };
  } catch {
    return { token: null, expired: false };
  }
}
