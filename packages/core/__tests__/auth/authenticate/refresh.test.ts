import { http, HttpResponse } from 'msw';
import { AUTH_HOST, AUTH_TOKEN_PATH } from '@spotify-confidence/shared-kernel';
import { server, tokenError } from '@spotify-confidence/testing';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { hasExpiredSession, readCredentials, refreshAccessToken } from '@auth/index.js';
import { writeCredentials } from '@auth/credentials/store.js';

const WEB_APP_CLIENT = '2fG3H4RhlAbIZm9Rfn32zTaILH7w1X4w';

/** Answers every token request and records the client_id each one was sent with. */
function recordTokenClients(): string[] {
  const clients: string[] = [];
  server.use(
    http.post(`https://${AUTH_HOST}${AUTH_TOKEN_PATH}`, async ({ request }) => {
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

  it('can refresh again when Auth0 does not rotate the refresh token', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    writeCredentials({ accessToken: 'old', refreshToken: 'r', clientId: 'cli-client' });
    server.use(
      http.post(`https://${AUTH_HOST}${AUTH_TOKEN_PATH}`, () =>
        HttpResponse.json({ access_token: buildTestJwt() }),
      ),
    );

    // Act
    await refreshAccessToken();
    const sut = recordTokenClients();
    await refreshAccessToken();

    // Assert
    expect(sut).toEqual(['cli-client']);
    expect(readCredentials()?.refreshToken).toBe('rotated');
  });

  describe('which client the refresh is sent with', () => {
    it('uses the client that issued the stored tokens', async () => {
      using _auth = prepareAuthTokens('none');
      writeCredentials({ accessToken: 'old', refreshToken: 'r', clientId: 'cli-client' });
      const sut = recordTokenClients();

      await refreshAccessToken();

      expect(sut).toEqual(['cli-client']);
    });

    it('asks for the same workspace scope the sign-in used', async () => {
      // Arrange
      using _auth = prepareAuthTokens('none');
      const scope = 'openid profile email offline_access workspace:acme-us';
      writeCredentials({ accessToken: 'old', refreshToken: 'r', clientId: 'cli-client', scope });
      let sentScope: string | null = null;
      server.use(
        http.post(`https://${AUTH_HOST}${AUTH_TOKEN_PATH}`, async ({ request }) => {
          sentScope = new URLSearchParams(await request.text()).get('scope');
          return HttpResponse.json({ access_token: buildTestJwt(), refresh_token: 'rotated' });
        }),
      );

      // Act
      await refreshAccessToken();

      // Assert
      expect(sentScope).toBe(scope);
      expect(readCredentials()).toMatchObject({ refreshToken: 'rotated', scope });
    });

    it('uses the web app client for credentials saved before the client was recorded', async () => {
      using _auth = prepareAuthTokens('none');
      writeCredentials({ accessToken: 'old', refreshToken: 'r' });
      const sut = recordTokenClients();

      await refreshAccessToken();

      expect(sut).toEqual([WEB_APP_CLIENT]);
    });

    it('records the client, so later refreshes keep using it', async () => {
      using _auth = prepareAuthTokens('none');
      writeCredentials({ accessToken: 'old', refreshToken: 'r' });
      recordTokenClients();

      await refreshAccessToken();

      expect(readCredentials()?.clientId).toBe(WEB_APP_CLIENT);
    });
  });
});
