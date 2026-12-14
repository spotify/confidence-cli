import { http, HttpResponse } from 'msw';
import { JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import { server } from '@spotify-confidence/testing';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import {
  authenticateWithDevice,
  beginDeviceLogin,
  finishDeviceLogin,
  readCredentials,
  refreshAccessToken,
  revokeDeviceToken,
} from '@auth/index.js';

const AUTHORIZE_URL = /\/v1\/device:authorize$/;
const TOKEN_URL = /\/v1\/device:token$/;
const REFRESH_URL = /\/v1\/device:refresh$/;
const REVOKE_URL = /\/v1\/device:revoke$/;

describe('device authorization flow', () => {
  it('polls through authorization_pending and slow_down until approved, then saves credentials', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    const jwt = buildTestJwt({
      region: 'EU',
      [JWT_CLAIMS.organization]: 'acme-dev',
      [JWT_CLAIMS.accountName]: 'Acme',
    });
    let polls = 0;
    server.use(
      http.post(AUTHORIZE_URL, () =>
        HttpResponse.json({
          deviceCode: 'dev-code-1',
          userCode: 'ABCD-EFGH',
          verificationUri: 'https://app.confidence.spotify.com/device',
          verificationUriComplete: 'https://app.confidence.spotify.com/device?code=ABCD-EFGH',
          expiresIn: 1800,
          interval: 1,
        }),
      ),
      http.post(TOKEN_URL, () => {
        polls += 1;
        if (polls === 1)
          return HttpResponse.json({ error: 'authorization_pending' }, { status: 400 });
        return HttpResponse.json({
          accessToken: jwt,
          apiClient: { clientId: 'cid-dev', clientSecret: 'csec-dev' },
        });
      }),
    );
    const prompts: string[] = [];

    // Act
    const sut = await authenticateWithDevice({
      intervalMs: 1,
      onPrompt: (auth) => prompts.push(auth.userCode),
    });

    // Assert
    expect(prompts).toEqual(['ABCD-EFGH']);
    expect(polls).toBe(2);
    expect(sut).toMatchObject({ accessToken: jwt, region: 'EU', workspace: 'Acme' });
    expect(readCredentials()).toMatchObject({
      accessToken: jwt,
      organization: 'acme-dev',
      apiClient: { clientId: 'cid-dev', clientSecret: 'csec-dev' },
    });
  });

  it('supports two-step beginDeviceLogin and finishDeviceLogin', async () => {
    using _auth = prepareAuthTokens('none');
    const jwt = buildTestJwt({
      [JWT_CLAIMS.region]: 'US',
      [JWT_CLAIMS.organization]: 'acme-us',
      [JWT_CLAIMS.accountName]: 'Acme US',
    });
    server.use(
      http.post(AUTHORIZE_URL, () =>
        HttpResponse.json({
          deviceCode: 'dev-code-2',
          userCode: 'WXYZ-1234',
          verificationUri: 'https://app.confidence.spotify.com/device',
          expiresIn: 1800,
          interval: 1,
        }),
      ),
      http.post(TOKEN_URL, () => HttpResponse.json({ accessToken: jwt })),
    );

    const started = await beginDeviceLogin();
    const sut = await finishDeviceLogin({ wait: false });

    expect(started.verificationUriComplete).toBe(
      'https://app.confidence.spotify.com/device?code=WXYZ-1234',
    );
    expect(sut).toMatchObject({ accessToken: jwt, region: 'US', workspace: 'Acme US' });
  });

  it('fails cleanly when the user denies approval in the browser', async () => {
    using _auth = prepareAuthTokens('none');
    server.use(
      http.post(AUTHORIZE_URL, () =>
        HttpResponse.json({
          deviceCode: 'dev-code-3',
          userCode: 'DENY-0000',
          verificationUri: 'https://app.confidence.spotify.com/device',
          expiresIn: 1800,
          interval: 1,
        }),
      ),
      http.post(TOKEN_URL, () => HttpResponse.json({ error: 'access_denied' }, { status: 400 })),
    );

    await expect(authenticateWithDevice({ intervalMs: 1 })).rejects.toThrow('denied');
  });

  it('rotates device refresh tokens via refreshAccessToken and revokes on logout', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    const initialJwt = buildTestJwt({
      region: 'EU',
      [JWT_CLAIMS.organization]: 'acme-dev',
      [JWT_CLAIMS.accountName]: 'Acme',
      exp: 1,
    });
    const freshJwt = buildTestJwt({
      region: 'EU',
      [JWT_CLAIMS.organization]: 'acme-dev',
      [JWT_CLAIMS.accountName]: 'Acme',
    });
    let revokedToken: string | undefined;
    server.use(
      http.post(AUTHORIZE_URL, () =>
        HttpResponse.json({
          deviceCode: 'dev-code-4',
          userCode: 'RFRS-1234',
          verificationUri: 'https://app.confidence.spotify.com/device',
          expiresIn: 1800,
          interval: 1,
        }),
      ),
      http.post(TOKEN_URL, () =>
        HttpResponse.json({ accessToken: initialJwt, refreshToken: 'rt-1' }),
      ),
      http.post(REFRESH_URL, async ({ request }) => {
        const body = (await request.json()) as { refreshToken?: string };
        expect(body.refreshToken).toBe('rt-1');
        return HttpResponse.json({ accessToken: freshJwt, refreshToken: 'rt-2' });
      }),
      http.post(REVOKE_URL, async ({ request }) => {
        const body = (await request.json()) as { refreshToken?: string };
        revokedToken = body.refreshToken;
        return HttpResponse.json({});
      }),
    );

    // Act
    await authenticateWithDevice({ intervalMs: 1 });
    const refreshed = await refreshAccessToken();
    await revokeDeviceToken(refreshed.refreshToken!);

    // Assert
    expect(refreshed.accessToken).toBe(freshJwt);
    expect(readCredentials()).toMatchObject({
      accessToken: freshJwt,
      refreshToken: 'rt-2',
      authSource: 'device',
    });
    expect(revokedToken).toBe('rt-2');
  });
});
