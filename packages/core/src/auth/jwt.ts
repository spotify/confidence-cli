import { JWT_CLAIMS, type Region } from '@spotify-confidence/shared-kernel';
import { MALFORMED_TOKEN_ERR } from './authenticate/constants.js';

export function decodeJwtPayload(token: string): Record<string, unknown> {
  try {
    const parts = token.split('.');
    const payload = Buffer.from(parts[1], 'base64url').toString('utf-8');
    return JSON.parse(payload) as Record<string, unknown>;
  } catch {
    throw new Error('Invalid JWT', { cause: MALFORMED_TOKEN_ERR });
  }
}

type TokenClaims = {
  region: Region;
  organization?: string;
  /** The workspace the token was issued for; tokens without one are rejected by the API. */
  accountName?: string;
  workspace?: string;
};

export function readClaims(token: string): TokenClaims {
  const payload = decodeJwtPayload(token);
  const accountName = payload[JWT_CLAIMS.accountName] as string | undefined;
  return {
    region: payload[JWT_CLAIMS.region] === 'US' ? 'US' : 'EU',
    organization: (payload.org_id ?? payload[JWT_CLAIMS.organization]) as string | undefined,
    accountName,
    workspace: accountName ?? (payload.email as string | undefined),
  };
}

export const extractRegion = (token: string) => readClaims(token).region;
export const extractOrganization = (token: string) => readClaims(token).organization;
export const extractAccountName = (token: string) => readClaims(token).accountName;
export const extractWorkspace = (token: string) => readClaims(token).workspace;

export function isValidToken(token: string): boolean {
  try {
    const payload = decodeJwtPayload(token);
    const exp = payload.exp as number | undefined;
    return !exp || Date.now() / 1000 <= exp;
  } catch {
    return false;
  }
}
