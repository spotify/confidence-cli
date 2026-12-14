import { http, HttpResponse } from 'msw';
import { API_CLIENT_TOKEN_URL, JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import { server } from '@spotify-confidence/testing';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import {
  authenticateWithClientCredentials,
  exchangeClientCredentials,
  hasExpiredSession,
  readCredentials,
  refreshAccessToken,
} from '@auth/index.js';
import { writeCredentials } from '@auth/credentials/store.js';

describe('client credentials authentication', () => {
  it('exchanges client_id and client_secret for a JWT access token', async () => {
    const token = buildTestJwt({
      region: 'EU',
      [JWT_CLAIMS.organization]: 'acme',
      [JWT_CLAIMS.accountName]: 'acme',
    });
    let capturedBody: unknown;
    server.use(
      http.post(API_CLIENT_TOKEN_URL, async ({ request }) => {
        capturedBody = await request.json();
        return HttpResponse.json({ accessToken: token, expiresIn: '86400' });
      }),
    );

    const sut = await exchangeClientCredentials({ clientId: 'cid-1', clientSecret: 'csec-1' });

    expect(capturedBody).toEqual({
      grantType: 'client_credentials',
      clientId: 'cid-1',
      clientSecret: 'csec-1',
    });
    expect(sut).toEqual({ accessToken: token, region: 'EU', workspace: 'acme' });
  });

  it('persists apiClient credentials and refreshes expired tokens using them', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    const firstToken = buildTestJwt({ region: 'US', [JWT_CLAIMS.organization]: 'acme', exp: 1 });
    const freshToken = buildTestJwt({ region: 'US', [JWT_CLAIMS.organization]: 'acme' });
    let calls = 0;
    server.use(
      http.post(API_CLIENT_TOKEN_URL, () => {
        calls += 1;
        return HttpResponse.json({
          accessToken: calls === 1 ? firstToken : freshToken,
          expiresIn: '86400',
        });
      }),
    );

    // Act
    await authenticateWithClientCredentials({ clientId: 'cid-2', clientSecret: 'csec-2' });
    const refreshed = await refreshAccessToken();

    // Assert
    expect(refreshed.accessToken).toBe(freshToken);
    expect(readCredentials()).toMatchObject({
      accessToken: freshToken,
      organization: 'acme',
      apiClient: { clientId: 'cid-2', clientSecret: 'csec-2' },
    });
  });

  it('marks 401 client credential rejections as an expired session', async () => {
    using _auth = prepareAuthTokens('none');
    writeCredentials({
      accessToken: buildTestJwt({ exp: 1 }),
      apiClient: { clientId: 'bad', clientSecret: 'creds' },
    });
    server.use(
      http.post(API_CLIENT_TOKEN_URL, () =>
        HttpResponse.json({ message: 'Invalid client credentials' }, { status: 401 }),
      ),
    );

    const sut = await refreshAccessToken().catch((err: unknown) => err);

    expect(hasExpiredSession(sut)).toBe(true);
  });
});
