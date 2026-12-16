import { http, HttpResponse } from 'msw';

import { readCredentials, track } from '@spotify-confidence/core';
import {
  AUTH_DEVICE_CODE_PATH,
  AUTH_TOKEN_PATH,
  JWT_CLAIMS,
} from '@spotify-confidence/shared-kernel';
import { countryCheck, server } from '@spotify-confidence/testing';
import { deviceAuthorization } from '@spotify-confidence/testing/auth';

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
const authorize = `*${AUTH_DEVICE_CODE_PATH}`;
const token = `*${AUTH_TOKEN_PATH}`;
const link = 'https://example.test/approve?id=123';
const grant = deviceAuthorization({ verification_uri_complete: link });

function approved() {
  return HttpResponse.json({
    access_token: buildTestJwt({ [JWT_CLAIMS.accountName]: 'accounts/test' }),
  });
}

function waitForApproval() {
  const approval = Promise.withResolvers<void>();
  server.use(
    http.post(token, async () => {
      await approval.promise;
      return approved();
    }),
  );
  return approval.resolve;
}

describe('AuthenticateScreen', () => {
  beforeEach(() => {
    vi.stubEnv('BROWSER', 'none');
    vi.stubEnv('CONFIDENCE_TOKEN', undefined);
    server.use(
      http.post(authorize, () => HttpResponse.json(grant)),
      http.post(token, approved),
      countryCheck(),
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('shows the login code until approval and continues to agent setup', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using project = createProjectDir();
    const approve = waitForApproval();
    using sut = renderApp({ ...testOpts, dir: project.path, ide: 'cursor' });
    await waitFor(() => expect(sut.lastFrame()).toContain('Create a new workspace'));

    // Act
    await act(() => sut.stdin.write(ENTER));

    // Assert
    await waitFor(() => {
      const frame = sut.lastFrame() ?? '';
      expect(frame).toContain('Waiting for browser login...');
      expect(frame).toContain(link);
      expect(frame).toContain(`Code: ${grant.user_code}`);
      expect(frame).not.toContain(grant.device_code);
    });
    approve();
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Authenticated as accounts/test');
      expect(sut.lastFrame()).not.toContain(link);
    });
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Select agent to set up');
      expect(sut.lastFrame()).toContain('Log in to Confidence');
    });
  });

  it('signs up with a device code without saving it, then asks for the workspace', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    const approve = waitForApproval();
    using sut = renderApp(testOpts);
    await waitFor(() => expect(sut.lastFrame()).toContain('Create a new workspace'));

    // Act
    await act(() => sut.stdin.write(ARROW_DOWN));
    await act(() => sut.stdin.write(ENTER));

    // Assert
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Waiting for browser sign-up...');
      expect(sut.lastFrame()).toContain(`Code: ${grant.user_code}`);
    });
    approve();
    await waitFor(() =>
      expect(sut.lastFrame()).toContain('Signed up. Next, set up your workspace.'),
    );
    await waitFor(() => expect(sut.lastFrame()).toContain('Create your workspace'));
    expect(readCredentials()).toBeNull();
  });

  it('stops signup in an unsupported country before any sign-in', async () => {
    using _auth = prepareAuthTokens('none');
    server.use(countryCheck(false));
    using sut = renderScreen(<AuthenticateScreen />, testOpts);
    await waitFor(() => expect(sut.lastFrame()).toContain('Create a new workspace'));

    await act(() => sut.stdin.write(ARROW_DOWN));
    await act(() => sut.stdin.write(ENTER));

    await waitFor(() => expect(sut.lastFrame()).toContain('Try again'));
    expect(sut.lastFrame()).not.toContain(link);
  });

  it('saves and reuses the named profile without changing the default account', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    const original = readCredentials();
    const opts = { ...testOpts, profile: 'work' };

    // Act
    {
      using sut = renderScreen(<AuthenticateScreen />, opts);
      await waitFor(() => expect(sut.lastFrame()).toContain('Log in to a Confidence account'));
      await act(() => sut.stdin.write(ENTER));
      await waitFor(() => expect(sut.lastFrame()).toContain('Authenticated as accounts/test'));
    }

    // Assert
    expect(readCredentials()).toEqual(original);
    using sut = renderScreen(<AuthenticateScreen />, opts);
    await waitFor(() =>
      expect(sut.lastFrame()).toContain('Found existing account (accounts/test)'),
    );
    await act(() => sut.stdin.write(ENTER));
    await waitFor(() => expect(sut.lastFrame()).toContain('Authenticated as accounts/test'));
  });

  it('returns to the login choices when signup is cancelled', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    server.use(
      http.post(token, () =>
        HttpResponse.json({ error: 'authorization_pending' }, { status: 400 }),
      ),
    );
    using sut = renderScreen(<AuthenticateScreen />, testOpts);
    await act(() => sut.stdin.write(ARROW_DOWN));
    await act(() => sut.stdin.write(ENTER));
    await waitFor(() => expect(sut.lastFrame()).toContain(link));

    // Act
    await act(() => sut.stdin.write(ESCAPE));

    // Assert
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Log in to a Confidence account');
      expect(sut.lastFrame()).not.toContain(grant.user_code);
      expect(sut.lastFrame()).not.toContain(link);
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

    await waitFor(() => expect(sut.lastFrame()).toContain('Your session expired or changed'));
  });

  it('offers workspace creation instead of using the existing account', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    const approve = waitForApproval();
    using sut = renderScreen(<AuthenticateScreen />, testOpts);
    await waitFor(() => expect(sut.lastFrame()).toContain('Use existing account'));

    // Act
    await act(() => sut.stdin.write(ARROW_DOWN));
    await act(() => sut.stdin.write(ARROW_DOWN));
    await act(() => sut.stdin.write(ENTER));

    // Assert
    await waitFor(() => expect(sut.lastFrame()).toContain('Waiting for browser sign-up...'));
    approve();
    await waitFor(() =>
      expect(sut.lastFrame()).toContain('Signed up. Next, set up your workspace.'),
    );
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
    await waitFor(() => expect(sut.lastFrame()).toContain('Create a new workspace'));

    await act(() => sut.stdin.write(ARROW_DOWN));
    await act(() => sut.stdin.write(ENTER));

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Code: DRY-RUN');
    });
    await waitFor(() => expect(sut.lastFrame()).toContain('Create your workspace'));
    expect(readCredentials()).toBeNull();
  });
});
