const BEARER_PREFIX = 'Bearer ';

export function bearerAuthorization(token: string): string {
  return `${BEARER_PREFIX}${token}`;
}
