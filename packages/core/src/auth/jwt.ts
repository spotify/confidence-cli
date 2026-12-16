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

export function extractRegion(token: string): Region {
  const payload = decodeJwtPayload(token);
  const region = payload[JWT_CLAIMS.region];
  return region === 'US' ? 'US' : 'EU';
}

export function extractOrganization(token: string): string | undefined {
  const payload = decodeJwtPayload(token);
  return (
    (payload.org_id as string | undefined) ??
    (payload[JWT_CLAIMS.organization] as string | undefined)
  );
}

/** The workspace the token was issued for; tokens without one are rejected by the API. */
export function extractAccountName(token: string): string | undefined {
  return decodeJwtPayload(token)[JWT_CLAIMS.accountName] as string | undefined;
}

export function extractWorkspace(token: string): string | undefined {
  return extractAccountName(token) ?? (decodeJwtPayload(token).email as string | undefined);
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
