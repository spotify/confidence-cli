import { describe, it, expect } from 'bun:test';
import { http, HttpResponse, AUTH_URL, server, tokenError } from '@spotify-confidence/testing';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { readCredentials, refreshAccessToken, SessionExpiredError } from '@auth/index.js';
import { writeCredentials } from '@auth/credentials/store.js';
import { WEB_APP_CLIENT_ID as WEB_APP_CLIENT } from '@auth/authenticate/constants.js';

function recordTokenClients(): string[] {
  const clients: string[] = [];
  server.use(
    http.post(AUTH_URL, async ({ request }) => {
      clients.push(new URLSearchParams(await request.text()).get('client_id') ?? '');
      return HttpResponse.json({
        access_token: buildTestJwt({ org_id: 'org_123' }),
        refresh_token: 'rotated',
        token_type: 'Bearer',
        expires_in: 3600,
      });
    }),
  );
  return clients;
}

describe('refreshAccessToken', () => {
  it.each([400, 401])(
    'reports an expired session when the token endpoint answers %i',
    async (status) => {
      using _auth = prepareAuthTokens('stale');
      server.use(tokenError(status));

      const sut = await refreshAccessToken().catch((err: unknown) => err);

      expect(sut).toBeInstanceOf(SessionExpiredError);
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

    expect(sut).toBeInstanceOf(SessionExpiredError);
  });

  it('reports a 403 that is not invalid_grant as a refresh failure', async () => {
    using _auth = prepareAuthTokens('stale');
    server.use(tokenError(403, { error: 'access_denied' }));

    const sut = await refreshAccessToken().catch((err: unknown) => err);

    expect(sut).not.toBeInstanceOf(SessionExpiredError);
  });

  it('reports the status of other token endpoint failures instead of an expired session', async () => {
    using _auth = prepareAuthTokens('stale');
    server.use(tokenError(503));

    const sut = await refreshAccessToken().catch((err: unknown) => err);

    expect(sut).not.toBeInstanceOf(SessionExpiredError);
    expect((sut as Error).message).toContain('503');
  });

  it('keeps the refresh token when Auth0 does not rotate it', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    writeCredentials({ accessToken: 'old', refreshToken: 'r', clientId: 'cli-client' });
    server.use(http.post(AUTH_URL, () => HttpResponse.json({ access_token: buildTestJwt() })));

    // Act
    await refreshAccessToken();

    // Assert
    expect(readCredentials()?.refreshToken).toBe('r');
  });

  describe('which client the refresh is sent with', () => {
    it('uses the client that issued the stored tokens', async () => {
      using _auth = prepareAuthTokens('none');
      writeCredentials({ accessToken: 'old', refreshToken: 'r', clientId: 'cli-client' });
      const sut = recordTokenClients();

      await refreshAccessToken();

      expect(sut).toEqual(['cli-client']);
    });

    it('uses and records the web app client for credentials saved before the client was recorded', async () => {
      using _auth = prepareAuthTokens('none');
      writeCredentials({ accessToken: 'old', refreshToken: 'r' });
      const sut = recordTokenClients();

      await refreshAccessToken();

      expect(sut).toEqual([WEB_APP_CLIENT]);
      expect(readCredentials()?.clientId).toBe(WEB_APP_CLIENT);
    });
  });
});
