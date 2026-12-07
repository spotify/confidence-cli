const BEARER_PREFIX = 'Bearer ';

export function bearerAuthorization(token: string): string {
  return `${BEARER_PREFIX}${token}`;
}

export function parseBearerToken(authorization: string | undefined): string | null {
  return authorization?.startsWith(BEARER_PREFIX)
    ? authorization.slice(BEARER_PREFIX.length)
    : null;
}
