import { JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import { http, HttpResponse } from 'msw';

import { readCredentials, track } from '@spotify-confidence/core';
import { server } from '@spotify-confidence/testing';

import { ScreenId } from '@ui/lib/session.js';
import { AuthenticateScreen } from '@ui/screens/authenticate/index.js';

import {
  act,
  renderScreen,
  renderApp,
  createProjectDir,
  prepareAuthTokens,
  buildTestJwt,
  ENTER,
  ARROW_DOWN,
  ESCAPE,
  waitFor,
} from '../testing-framework/index.js';

vi.mock('@spotify-confidence/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@spotify-confidence/core')>()),
  track: vi.fn(),
}));

const testOpts = { screen: ScreenId.Authenticate };
const authorize = /\/oauth\/device\/code$/;
const token = /\/oauth\/token$/;
const link = 'https://example.test/approve?id=123';

function pending() {
  return HttpResponse.json({ error: 'authorization_pending' }, { status: 400 });
}

describe('AuthenticateScreen', () => {
  beforeEach(() => {
    vi.stubEnv('BROWSER', 'none');
    server.use(
      http.post(authorize, () =>
        HttpResponse.json({
          device_code: 'private-device-code',
          user_code: 'ABCD-EFGH',
          verification_uri: 'https://example.test/device',
          verification_uri_complete: link,
          interval: 1,
        }),
      ),
      http.post(token, () =>
        HttpResponse.json({
          access_token: buildTestJwt({
            email: 'test@example.com',
            [JWT_CLAIMS.accountName]: 'accounts/test',
          }),
        }),
      ),
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ['login', 'Waiting for browser login...', 'Log in to Confidence'],
    ['signup', 'Waiting for browser sign-up...', 'Create Confidence account'],
  ] as const)(
    'shows the hosted %s link and user code until approval',
    async (mode, spinner, stepLabel) => {
      // Arrange
      using _auth = prepareAuthTokens('none');
      using project = createProjectDir();
      server.use(http.post(token, pending, { once: true }));
      using sut = renderApp({ ...testOpts, dir: project.path, ide: 'cursor', profile: 'work' });
      await waitFor(() => expect(sut.lastFrame()).toContain('Create a new Confidence account'));

      // Act
      if (mode === 'signup') await act(() => sut.stdin.write(ARROW_DOWN));
      await act(() => sut.stdin.write(ENTER));

      // Assert
      await waitFor(() => {
        expect(sut.lastFrame()).toContain(spinner);
        expect(sut.lastFrame()).toContain(link);
        expect(sut.lastFrame()).toContain('Code: ABCD-EFGH');
        expect(sut.lastFrame()).not.toContain('private-device-code');
      });
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Authenticated as accounts/test');
        expect(sut.lastFrame()).not.toContain(link);
      });
      expect(readCredentials('work')?.accessToken).toBeTruthy();
      expect(readCredentials()).toBeNull();
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Select agent to set up');
        expect(sut.lastFrame()).toContain(stepLabel);
      });
    },
  );

  it('returns to the login choices when signup is cancelled', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    server.use(http.post(token, pending));
    using sut = renderScreen(<AuthenticateScreen />, testOpts);
    await act(() => sut.stdin.write(ARROW_DOWN));
    await act(() => sut.stdin.write(ENTER));
    await waitFor(() => expect(sut.lastFrame()).toContain(link));

    // Act
    await act(() => sut.stdin.write(ESCAPE));

    // Assert
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Log in to a Confidence account');
      expect(sut.lastFrame()).not.toContain('ABCD-EFGH');
    });
    expect(track).toHaveBeenCalledWith({ step: 'authenticate.signup.result', action: 'aborted' });
  });

  it('uses an existing valid access token without a refresh token', async () => {
    using _auth = prepareAuthTokens('valid');
    using sut = renderScreen(<AuthenticateScreen />, testOpts);
    await waitFor(() => expect(sut.lastFrame()).toContain('Use existing account'));

    await act(() => sut.stdin.write(ENTER));

    await waitFor(() => expect(sut.lastFrame()).toContain('Authenticated as existing@example.com'));
  });

  it('prompts again if the session changes before confirmation', async () => {
    using _auth = prepareAuthTokens('valid');
    using sut = renderScreen(<AuthenticateScreen />, testOpts);
    await waitFor(() => expect(sut.lastFrame()).toContain('Use existing account'));

    vi.stubEnv('CONFIDENCE_TOKEN', buildTestJwt({ email: 'different@example.com' }));
    await act(() => sut.stdin.write(ENTER));

    await waitFor(() => expect(sut.lastFrame()).toContain('Log in to a Confidence account'));
  });

  it('can sign up instead of using the existing account', async () => {
    using _auth = prepareAuthTokens('valid');
    using sut = renderScreen(<AuthenticateScreen />, testOpts);
    await waitFor(() => expect(sut.lastFrame()).toContain('Create a new account'));

    await act(() => sut.stdin.write(ARROW_DOWN));
    await act(() => sut.stdin.write(ARROW_DOWN));
    await act(() => sut.stdin.write(ENTER));

    await waitFor(() => expect(sut.lastFrame()).toContain('Authenticated as accounts/test'));
  });

  it('allows retrying after a failed login without displaying server errors', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    server.use(
      http.post(
        authorize,
        () => HttpResponse.json({ message: 'internal details' }, { status: 500 }),
        { once: true },
      ),
    );
    using sut = renderScreen(<AuthenticateScreen />, testOpts);

    // Act
    await act(() => sut.stdin.write(ENTER));
    await waitFor(() => expect(sut.lastFrame()).toContain('Try again'));
    expect(sut.lastFrame()).not.toContain('internal details');
    await act(() => sut.stdin.write(ENTER));
    await waitFor(() => expect(sut.lastFrame()).toContain('Log in to a Confidence account'));
    await act(() => sut.stdin.write(ENTER));

    // Assert
    await waitFor(() => expect(sut.lastFrame()).toContain('Authenticated as accounts/test'));
  });

  it('simulates signup in dry-run mode', async () => {
    using _auth = prepareAuthTokens('none');
    using sut = renderApp({ ...testOpts, dryRun: true });
    await waitFor(() => expect(sut.lastFrame()).toContain('Create a new Confidence account'));

    await act(() => sut.stdin.write(ARROW_DOWN));
    await act(() => sut.stdin.write(ENTER));

    await waitFor(() => expect(sut.lastFrame()).toContain('Code: DRY-RUN'));
    await waitFor(() => expect(sut.lastFrame()).toContain('Authenticated as demo@example.com'));
  });
});
