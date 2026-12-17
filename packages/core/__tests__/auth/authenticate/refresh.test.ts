import { describe, it, expect } from 'bun:test';
import { server, tokenError } from '@spotify-confidence/testing';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { hasExpiredSession, refreshAccessToken } from '@auth/index.js';

describe('refreshAccessToken', () => {
  it.each([400, 401])(
    'reports an expired session when the token endpoint answers %i',
    async (status) => {
      using _auth = prepareAuthTokens('stale');
      server.use(tokenError(status));

      const sut = await refreshAccessToken().catch((err: unknown) => err);

      expect(hasExpiredSession(sut)).toBe(true);
    },
  );

  it('reports an expired session when a revoked refresh token is refused with 403', async () => {
    using _auth = prepareAuthTokens('stale');
    server.use(
      tokenError(403, {
        error: 'invalid_grant',
        error_description: 'Unknown or invalid refresh token.',
      }),
    );

    const sut = await refreshAccessToken().catch((err: unknown) => err);

    expect(hasExpiredSession(sut)).toBe(true);
  });

  it('reports a 403 that is not invalid_grant as a refresh failure', async () => {
    using _auth = prepareAuthTokens('stale');
    server.use(tokenError(403, { error: 'access_denied' }));

    const sut = await refreshAccessToken().catch((err: unknown) => err);

    expect(hasExpiredSession(sut)).toBe(false);
  });

  it('reports the status of other token endpoint failures instead of an expired session', async () => {
    using _auth = prepareAuthTokens('stale');
    server.use(tokenError(503));

    const sut = await refreshAccessToken().catch((err: unknown) => err);

    expect(hasExpiredSession(sut)).toBe(false);
    expect((sut as Error).message).toContain('503');
  });
});
