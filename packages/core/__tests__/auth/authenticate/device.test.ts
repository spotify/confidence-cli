import { ENV_VARS, JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import {
  AUTH_URL,
  DEVICE_CODE_URL,
  http,
  HttpResponse,
  passthrough,
  server,
} from '@spotify-confidence/testing';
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
} from '#auth/index.js';
import { CLI_CLIENT_ID } from '#auth/authenticate/constants.js';

const workspaceToken = buildTestJwt({
  [JWT_CLAIMS.region]: 'US',
  [JWT_CLAIMS.organization]: 'acme-us',
  [JWT_CLAIMS.accountName]: 'Acme',
});

const approve = () =>
  http.post(AUTH_URL, () => HttpResponse.json({ access_token: workspaceToken }));
const slowDown = (opts?: { once: boolean }) =>
  http.post(AUTH_URL, () => HttpResponse.json({ error: 'slow_down' }, { status: 429 }), opts);
const pending = (opts?: { once: boolean }) =>
  http.post(
    AUTH_URL,
    () => HttpResponse.json({ error: 'authorization_pending' }, { status: 400 }),
    opts,
  );

/** Uses a real connection: a mocked failure isn't the error Bun throws. */
function connectToAuthHost(url: string) {
  vi.stubEnv(ENV_VARS.authUrl, url);
  server.use(http.post(`${url}/*`, () => passthrough()));
}
const goOffline = () => connectToAuthHost('http://127.0.0.1:9');

describe('device authorization flow', () => {
  beforeEach(() => {
    server.use(http.post(DEVICE_CODE_URL, () => HttpResponse.json(deviceAuthorization())));
  });

  it('prompts once and saves the workspace after approval', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    server.use(pending({ once: true }), approve());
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
      clientId: CLI_CLIENT_ID,
    });
  });

  it('requests an access-only grant and uses the supplied verification link', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    const link = 'https://auth.confidence.dev/verify/123';
    let authorizeBody: unknown;
    server.use(
      http.post(DEVICE_CODE_URL, async ({ request }) => {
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
  });

  it('says to check the network when the sign-in cannot start', async () => {
    using _auth = prepareAuthTokens('none');
    goOffline();
    const sut = authenticateWithDevice({ onPrompt: vi.fn() });
    await expect(sut).rejects.toThrow(/Check your network connection/);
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
      http.post(AUTH_URL, () =>
        HttpResponse.json(
          { error: 'access_denied', error_description: 'Approval declined.' },
          { status: 403 },
        ),
      ),
    );

    await expect(authenticateWithDevice()).rejects.toThrow('Approval declined.');
    await expect(finishDeviceLogin()).rejects.toMatchObject({ nextStep: 'restart' });
  });

  it.each([
    ['503', () => server.use(http.post(AUTH_URL, () => new HttpResponse(null, { status: 503 })))],
    ['offline', goOffline],
  ] as const)('keeps the pending sign-in after a temporary failure (%s)', async (_name, fail) => {
    using _auth = prepareAuthTokens('none');
    await beginDeviceLogin();

    fail();
    await expect(finishDeviceLogin({ wait: false })).rejects.toMatchObject({ nextStep: 'finish' });

    vi.stubEnv(ENV_VARS.authUrl, undefined);
    server.use(approve());
    await expect(finishDeviceLogin()).resolves.toMatchObject({ accessToken: workspaceToken });
  });

  it('fails instead of waiting when the sign-in server redirects', async () => {
    using _auth = prepareAuthTokens('none');
    await using host = Bun.serve({
      port: 0,
      fetch: () => new Response(null, { status: 302, headers: { Location: '/elsewhere' } }),
    });
    await beginDeviceLogin();

    connectToAuthHost(host.url.origin);

    await expect(finishDeviceLogin()).rejects.toThrow(/redirect/i);
  });

  it('keeps waiting through a temporary outage during a signup identity', async () => {
    using _auth = prepareAuthTokens('none');
    server.use(
      http.post(AUTH_URL, () => new HttpResponse(null, { status: 503 }), { once: true }),
      approve(),
    );

    await expect(identifyWithDevice()).resolves.toMatchObject({ accessToken: workspaceToken });
  });

  it('honors slow_down across non-blocking checks', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now());
    server.use(slowDown({ once: true }), approve());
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

  it.each([
    ['gives up without', slowDown(), { nextStep: 'restart' }],
    ['accepts', approve(), { accessToken: workspaceToken }],
  ])(
    'polls once more at expiry and %s an approval in the final interval',
    async (_, last, outcome) => {
      using _auth = prepareAuthTokens('none');
      server.use(
        http.post(DEVICE_CODE_URL, () => HttpResponse.json(deviceAuthorization({ expires_in: 1 }))),
        slowDown({ once: true }),
        last,
      );

      const sut = authenticateWithDevice();

      if ('nextStep' in outcome) await expect(sut).rejects.toMatchObject(outcome);
      else await expect(sut).resolves.toMatchObject(outcome);
    },
  );

  it('does not save a sign-in without a workspace', async () => {
    using _auth = prepareAuthTokens('none');
    server.use(http.post(AUTH_URL, () => HttpResponse.json({ access_token: buildTestJwt() })));

    await expect(authenticateWithDevice()).rejects.toThrow('Pick a workspace in the browser');
    expect(readCredentials()).toBeNull();
  });

  it('returns a signup identity without saving it or replacing an unfinished login', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    const identity = buildTestJwt();
    await beginDeviceLogin();
    server.use(
      http.post(DEVICE_CODE_URL, () =>
        HttpResponse.json(deviceAuthorization({ device_code: 'signup' })),
      ),
      http.post(AUTH_URL, async ({ request }) => {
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
