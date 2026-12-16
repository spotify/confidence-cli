import { http, HttpResponse } from 'msw';
import { JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import { server } from '@spotify-confidence/testing';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import {
  authenticateWithDevice,
  beginDeviceLogin,
  finishDeviceLogin,
  identifyWithDevice,
  readCredentials,
} from '@auth/index.js';

const AUTHORIZE_URL = /\/oauth\/device\/code$/;
const TOKEN_URL = /\/oauth\/token$/;
const ACTIVATE = 'https://auth.confidence.dev/activate';

describe('device authorization flow', () => {
  beforeEach(() => vi.stubEnv('BROWSER', 'none'));
  afterEach(() => vi.unstubAllEnvs());

  it('polls through authorization_pending and saves the session after approval', async () => {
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
          device_code: 'dev-code-1',
          user_code: 'ABCD-EFGH',
          verification_uri: ACTIVATE,
          verification_uri_complete: `${ACTIVATE}?user_code=ABCD-EFGH`,
          expires_in: 1800,
          interval: 1,
        }),
      ),
      http.post(TOKEN_URL, () => {
        polls += 1;
        if (polls === 1)
          return HttpResponse.json({ error: 'authorization_pending' }, { status: 400 });
        return HttpResponse.json({
          access_token: jwt,
          token_type: 'Bearer',
          expires_in: 86400,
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
    expect(polls).toBeGreaterThan(1);
    expect(sut).toMatchObject({ accessToken: jwt, region: 'EU', workspace: 'Acme' });
    expect(readCredentials()).toEqual({
      accessToken: jwt,
      organization: 'acme-dev',
      clientId: expect.any(String),
    });
  });

  it('supports two-step beginDeviceLogin and finishDeviceLogin for a named workspace', async () => {
    using _auth = prepareAuthTokens('none');
    const jwt = buildTestJwt({
      [JWT_CLAIMS.region]: 'US',
      [JWT_CLAIMS.organization]: 'acme-us',
      [JWT_CLAIMS.accountName]: 'Acme US',
    });
    let authorizeBody: unknown;
    server.use(
      http.post(AUTHORIZE_URL, async ({ request }) => {
        authorizeBody = Object.fromEntries(new URLSearchParams(await request.text()));
        return HttpResponse.json({
          device_code: 'dev-code-2',
          user_code: 'WXYZ-1234',
          verification_uri: ACTIVATE,
          expires_in: 1800,
          interval: 1,
        });
      }),
      http.post(TOKEN_URL, () => HttpResponse.json({ access_token: jwt })),
    );

    const started = await beginDeviceLogin();
    const sut = await finishDeviceLogin({ wait: false });

    expect(authorizeBody).toMatchObject({
      audience: 'https://confidence.dev/',
      scope: 'openid profile email',
    });
    expect(started.verificationUriComplete).toBe(`${ACTIVATE}?user_code=WXYZ-1234`);
    expect(sut).toMatchObject({ accessToken: jwt, region: 'US', workspace: 'Acme US' });
  });

  it('does not let a cancelled wizard sign-in complete later', async () => {
    using _auth = prepareAuthTokens('none');
    const controller = new AbortController();
    server.use(
      http.post(AUTHORIZE_URL, () =>
        HttpResponse.json({
          device_code: 'cancelled',
          user_code: 'TEST-CODE',
          verification_uri: ACTIVATE,
        }),
      ),
    );

    const sut = authenticateWithDevice({
      signal: controller.signal,
      onPrompt: () => controller.abort(),
    });

    await expect(sut).rejects.toThrow(/cancel/i);
    await expect(finishDeviceLogin({ wait: false })).rejects.toThrow('No device sign-in');
    expect(readCredentials()).toBeNull();
  });

  it('shows why Auth0 denied the sign-in', async () => {
    using _auth = prepareAuthTokens('none');
    server.use(
      http.post(AUTHORIZE_URL, () =>
        HttpResponse.json({
          device_code: 'dev-code-3',
          user_code: 'DENY-0000',
          verification_uri: ACTIVATE,
          expires_in: 1800,
          interval: 1,
        }),
      ),
      http.post(TOKEN_URL, () =>
        HttpResponse.json(
          {
            error: 'access_denied',
            error_description: 'Pick a workspace in the browser to sign in to Confidence.',
          },
          { status: 403 },
        ),
      ),
    );

    await expect(authenticateWithDevice({ intervalMs: 1 })).rejects.toThrow(
      'Pick a workspace in the browser to sign in to Confidence.',
    );
  });

  it('keeps the pending sign-in after a temporary Auth0 outage', async () => {
    using _auth = prepareAuthTokens('none');
    const jwt = buildTestJwt({ [JWT_CLAIMS.accountName]: 'Acme' });
    server.use(
      http.post(AUTHORIZE_URL, () =>
        HttpResponse.json({
          device_code: 'test',
          user_code: 'BCDF-GHJK',
          verification_uri: ACTIVATE,
          expires_in: '1800',
          interval: '5',
        }),
      ),
      http.post(TOKEN_URL, () => new HttpResponse(null, { status: 503 }), { once: true }),
      http.post(TOKEN_URL, () => HttpResponse.json({ access_token: jwt })),
    );

    const sut = await beginDeviceLogin();

    expect(sut).toMatchObject({ expiresIn: 1800 });
    await expect(finishDeviceLogin()).rejects.toMatchObject({ nextStep: 'finish' });
    await expect(finishDeviceLogin()).resolves.toMatchObject({ accessToken: jwt });
  });

  it('does not save a sign-in without a workspace', async () => {
    using _auth = prepareAuthTokens('none');
    server.use(
      http.post(AUTHORIZE_URL, () =>
        HttpResponse.json({
          device_code: 'personal',
          user_code: 'PRSN-0000',
          verification_uri: ACTIVATE,
          expires_in: 1800,
          interval: 1,
        }),
      ),
      http.post(TOKEN_URL, () => HttpResponse.json({ access_token: buildTestJwt({}) })),
    );

    await expect(authenticateWithDevice({ intervalMs: 1 })).rejects.toThrow(
      'Pick a workspace in the browser',
    );
    expect(readCredentials()).toBeNull();
  });

  it('returns a signup identity without a workspace and without saving it', async () => {
    using _auth = prepareAuthTokens('none');
    const jwt = buildTestJwt({});
    server.use(
      http.post(AUTHORIZE_URL, () =>
        HttpResponse.json({
          device_code: 'signup',
          user_code: 'SGNP-0000',
          verification_uri: ACTIVATE,
          expires_in: 1800,
          interval: 1,
        }),
      ),
      http.post(TOKEN_URL, () => HttpResponse.json({ access_token: jwt })),
    );

    const sut = await identifyWithDevice({ intervalMs: 1 });

    expect(sut.accessToken).toBe(jwt);
    expect(readCredentials()).toBeNull();
  });
});
