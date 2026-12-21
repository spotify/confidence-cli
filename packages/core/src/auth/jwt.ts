import { JWT_CLAIMS, type Region } from '@spotify-confidence/shared-kernel';
import { MalformedTokenError } from './errors.js';

export function decodeJwtPayload(token: string): Record<string, unknown> {
  try {
    const parts = token.split('.');
    const payload = Buffer.from(parts[1], 'base64url').toString('utf-8');
    return JSON.parse(payload) as Record<string, unknown>;
  } catch {
    throw new MalformedTokenError();
  }
}

export type TokenClaims = {
  region: Region;
  organization?: string;
  /** The workspace the token was issued for; tokens without one are rejected by the API. */
  accountName?: string;
  workspace?: string;
  /** Expiry, in seconds since the epoch. */
  exp?: number;
};

export function readClaims(token: string): TokenClaims {
  const payload = decodeJwtPayload(token);
  const accountName = payload[JWT_CLAIMS.accountName] as string | undefined;
  return {
    region: payload[JWT_CLAIMS.region] === 'US' ? 'US' : 'EU',
    organization: (payload.org_id ?? payload[JWT_CLAIMS.organization]) as string | undefined,
    accountName,
    workspace: accountName ?? (payload.email as string | undefined),
    exp: typeof payload.exp === 'number' ? payload.exp : undefined,
  };
}

export function isValidToken(token: string): boolean {
  try {
    const payload = decodeJwtPayload(token);
    const exp = payload.exp as number | undefined;
    return !exp || Date.now() / 1000 <= exp;
  } catch {
    return false;
  }
}
