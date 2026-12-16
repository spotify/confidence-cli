import { http, HttpResponse } from 'msw';
import { JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import { server } from '@spotify-confidence/testing';
import {
  buildTestJwt,
  deviceAuthorization,
  prepareAuthTokens,
} from '@spotify-confidence/testing/auth';
import {
  authenticateWithDevice,
  beginDeviceLogin,
  finishDeviceLogin,
  identifyWithDevice,
  readCredentials,
  type DeviceAuthorization,
} from '@auth/index.js';

const AUTHORIZE_URL = /\/oauth\/device\/code$/;
const TOKEN_URL = /\/oauth\/token$/;
const workspaceToken = buildTestJwt({
  [JWT_CLAIMS.region]: 'US',
  [JWT_CLAIMS.organization]: 'acme-us',
  [JWT_CLAIMS.accountName]: 'Acme',
});

describe('device authorization flow', () => {
  beforeEach(() => {
    vi.stubEnv('BROWSER', 'none');
    server.use(http.post(AUTHORIZE_URL, () => HttpResponse.json(deviceAuthorization())));
  });
  afterEach(() => vi.unstubAllEnvs());

  it('prompts once and saves the workspace after approval', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    server.use(
      http.post(
        TOKEN_URL,
        () => HttpResponse.json({ error: 'authorization_pending' }, { status: 400 }),
        { once: true },
      ),
      http.post(TOKEN_URL, () => HttpResponse.json({ access_token: workspaceToken })),
    );
    const prompts: DeviceAuthorization[] = [];

    // Act
    const sut = await authenticateWithDevice({ onPrompt: (auth) => prompts.push(auth) });

    // Assert
    expect(prompts).toEqual([
      {
        userCode: 'TEST-CODE',
        verificationUri: 'https://auth.confidence.dev/activate',
        verificationUriComplete: 'https://auth.confidence.dev/activate?user_code=TEST-CODE',
        expiresIn: 1800,
      },
    ]);
    expect(sut).toMatchObject({ accessToken: workspaceToken, region: 'US', workspace: 'Acme' });
    expect(readCredentials()).toEqual({
      accessToken: workspaceToken,
      organization: 'acme-us',
      clientId: expect.any(String),
    });
  });

  it('requests an access-only grant and uses the supplied verification link', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    const link = 'https://auth.confidence.dev/verify/123';
    let authorizeBody: unknown;
    server.use(
      http.post(AUTHORIZE_URL, async ({ request }) => {
        authorizeBody = Object.fromEntries(new URLSearchParams(await request.text()));
        return HttpResponse.json(
          deviceAuthorization({ verification_uri_complete: link, expires_in: '600' }),
        );
      }),
    );

    // Act
    const sut = await beginDeviceLogin();

    // Assert
    expect(authorizeBody).toMatchObject({
      audience: 'https://confidence.dev/',
      scope: 'openid profile email',
    });
    expect(sut).toMatchObject({ verificationUriComplete: link, expiresIn: 600 });
    expect(sut).not.toHaveProperty('deviceCode');
  });

  it('does not let a cancelled wizard sign-in complete later', async () => {
    using _auth = prepareAuthTokens('none');
    const controller = new AbortController();

    const sut = authenticateWithDevice({
      signal: controller.signal,
      onPrompt: () => controller.abort(),
    });

    await expect(sut).rejects.toThrow(/cancel/i);
    await expect(finishDeviceLogin({ wait: false })).rejects.toThrow('No device sign-in');
    expect(readCredentials()).toBeNull();
  });

  it('shows why Auth0 denied the sign-in and stops offering to resume it', async () => {
    using _auth = prepareAuthTokens('none');
    server.use(
      http.post(TOKEN_URL, () =>
        HttpResponse.json(
          { error: 'access_denied', error_description: 'Approval declined.' },
          { status: 403 },
        ),
      ),
    );

    await expect(authenticateWithDevice()).rejects.toThrow('Approval declined.');
    await expect(finishDeviceLogin()).rejects.toMatchObject({ nextStep: 'restart' });
  });

  it.each([503, 'offline'])(
    'keeps the pending sign-in after a temporary failure (%s)',
    async (failure) => {
      using _auth = prepareAuthTokens('none');
      server.use(
        http.post(
          TOKEN_URL,
          () =>
            typeof failure === 'number'
              ? new HttpResponse(null, { status: failure })
              : HttpResponse.error(),
          { once: true },
        ),
        http.post(TOKEN_URL, () => HttpResponse.json({ access_token: workspaceToken })),
      );

      await beginDeviceLogin();

      await expect(finishDeviceLogin({ wait: false })).rejects.toMatchObject({
        nextStep: 'finish',
      });
      await expect(finishDeviceLogin()).resolves.toMatchObject({ accessToken: workspaceToken });
    },
  );

  it.each([
    ['sign-in', () => authenticateWithDevice()],
    ['signup identity', () => identifyWithDevice()],
  ])('keeps waiting through a temporary outage during a %s', async (_name, signIn) => {
    using _auth = prepareAuthTokens('none');
    server.use(
      http.post(TOKEN_URL, () => new HttpResponse(null, { status: 503 }), { once: true }),
      http.post(TOKEN_URL, () => HttpResponse.json({ access_token: workspaceToken })),
    );

    await expect(signIn()).resolves.toMatchObject({ accessToken: workspaceToken });
  });

  it('honors slow_down across non-blocking checks', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now());
    server.use(
      http.post(TOKEN_URL, () => HttpResponse.json({ error: 'slow_down' }, { status: 429 }), {
        once: true,
      }),
      http.post(TOKEN_URL, () => HttpResponse.json({ access_token: workspaceToken })),
    );
    await beginDeviceLogin();

    // Act
    const check = () => finishDeviceLogin({ wait: false });
    await expect(check()).rejects.toMatchObject({ nextStep: 'finish' });
    clock.mockReturnValue(Date.now() + 1000);

    // Assert
    await expect(check()).rejects.toMatchObject({ nextStep: 'finish' });
    clock.mockReturnValue(Date.now() + 5000);
    await expect(check()).resolves.toMatchObject({ workspace: 'Acme' });
  });

  it('polls once more at expiry, then gives up', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    let polls = 0;
    server.use(
      http.post(AUTHORIZE_URL, () => HttpResponse.json(deviceAuthorization({ expires_in: 1 }))),
      http.post(TOKEN_URL, () => {
        polls++;
        return HttpResponse.json({ error: 'slow_down' }, { status: 429 });
      }),
    );

    // Act
    const sut = authenticateWithDevice();

    // Assert
    await expect(sut).rejects.toMatchObject({ nextStep: 'restart' });
    expect(polls).toBe(2);
  });

  it('accepts an approval given during the final interval', async () => {
    using _auth = prepareAuthTokens('none');
    server.use(
      http.post(AUTHORIZE_URL, () => HttpResponse.json(deviceAuthorization({ expires_in: 1 }))),
      http.post(TOKEN_URL, () => HttpResponse.json({ error: 'slow_down' }, { status: 429 }), {
        once: true,
      }),
      http.post(TOKEN_URL, () => HttpResponse.json({ access_token: workspaceToken })),
    );

    await expect(authenticateWithDevice()).resolves.toMatchObject({ accessToken: workspaceToken });
  });

  it('does not save a sign-in without a workspace', async () => {
    using _auth = prepareAuthTokens('none');
    server.use(http.post(TOKEN_URL, () => HttpResponse.json({ access_token: buildTestJwt() })));

    await expect(authenticateWithDevice()).rejects.toThrow('Pick a workspace in the browser');
    expect(readCredentials()).toBeNull();
  });

  it('returns a signup identity without saving it or replacing an unfinished login', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    const identity = buildTestJwt();
    await beginDeviceLogin();
    server.use(
      http.post(AUTHORIZE_URL, () =>
        HttpResponse.json(deviceAuthorization({ device_code: 'signup' })),
      ),
      http.post(TOKEN_URL, async ({ request }) => {
        const code = new URLSearchParams(await request.text()).get('device_code');
        return HttpResponse.json({ access_token: code === 'signup' ? identity : workspaceToken });
      }),
    );

    // Act
    const sut = await identifyWithDevice();

    // Assert
    expect(sut.accessToken).toBe(identity);
    expect(readCredentials()).toBeNull();
    await expect(finishDeviceLogin({ wait: false })).resolves.toMatchObject({ workspace: 'Acme' });
  });
});
