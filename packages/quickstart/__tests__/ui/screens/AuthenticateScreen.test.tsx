import { describe, it, expect, beforeEach } from 'bun:test';
import { JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import {
  http,
  HttpResponse,
  approveDeviceLogin,
  AUTH_URL as token,
  DEVICE_CODE_URL as authorize,
  countryCheck,
  server,
} from '@spotify-confidence/testing';
import { deviceAuthorization } from '@spotify-confidence/testing/auth';
import { stubEnv } from '@spotify-confidence/testing/mocks';

const { readCredentials } = await import('@spotify-confidence/core');
const { ScreenId } = await import('#ui/lib/session.js');
const { AuthenticateScreen } = await import('#ui/screens/authenticate/index.js');
const {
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
} = await import('../testing-framework/index.js');

const testOpts = { screen: ScreenId.Authenticate };
const link = 'https://example.test/approve?id=123';
const grant = deviceAuthorization({ verification_uri_complete: link });

const workspaceToken = buildTestJwt({ [JWT_CLAIMS.accountName]: 'accounts/test' });

function waitForApproval() {
  const approval = Promise.withResolvers<void>();
  server.use(
    http.post(token, async () => {
      await approval.promise;
      return HttpResponse.json({ access_token: workspaceToken });
    }),
  );
  return approval.resolve;
}

/** Waits for `option`, then picks it by pressing the arrow down `downs` times. */
async function choose(sut: ReturnType<typeof renderScreen>, option: string, downs = 0) {
  await waitFor(() => expect(sut.lastFrame()).toContain(option));
  for (let i = 0; i < downs; i++) await act(() => sut.stdin.write(ARROW_DOWN));
  await act(() => sut.stdin.write(ENTER));
}

describe('AuthenticateScreen', () => {
  beforeEach(() => {
    stubEnv('CONFIDENCE_TOKEN', undefined);
    approveDeviceLogin(workspaceToken, { grant: { verification_uri_complete: link } });
    server.use(countryCheck());
  });

  it('shows the login code until approval and continues to agent setup', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using project = createProjectDir();
    const approve = waitForApproval();
    using sut = renderApp({ ...testOpts, dir: project.path, ide: 'cursor' });

    // Act
    await choose(sut, 'Log in to a Confidence account');

    // Assert
    await waitFor(() => {
      expect(sut.lastFrame()).toContain(link);
      expect(sut.lastFrame()).toContain(`Code: ${grant.user_code}`);
    });
    approve();
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Authenticated as accounts/test');
      expect(sut.lastFrame()).not.toContain(link);
    });
    await waitFor(() => expect(sut.lastFrame()).toContain('Select agent to set up'));
  });

  it('signs up instead of using the existing account, without saving the sign-in', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    const original = readCredentials();
    const approve = waitForApproval();
    using sut = renderApp(testOpts);

    // Act
    await choose(sut, 'Use existing account', 2);

    // Assert
    await waitFor(() => expect(sut.lastFrame()).toContain('Waiting for browser sign-up...'));
    approve();
    await waitFor(() => expect(sut.lastFrame()).toContain('Create your workspace'));
    expect(readCredentials()).toEqual(original);
  });

  it('saves and reuses the named profile without changing the default account', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    const original = readCredentials();
    const opts = { ...testOpts, profile: 'work' };

    // Act
    {
      using sut = renderScreen(<AuthenticateScreen />, opts);
      await choose(sut, 'Log in to a Confidence account');
      await waitFor(() => expect(sut.lastFrame()).toContain('Authenticated as accounts/test'));
    }

    // Assert
    expect(readCredentials()).toEqual(original);
    using sut = renderScreen(<AuthenticateScreen />, opts);
    await choose(sut, 'Found existing account (accounts/test)');
    await waitFor(() => expect(sut.lastFrame()).toContain('Authenticated as accounts/test'));
  });

  it('returns to the login choices when signup is cancelled', async () => {
    using _auth = prepareAuthTokens('none');
    waitForApproval();
    using sut = renderScreen(<AuthenticateScreen />, testOpts);
    await choose(sut, 'Create a new workspace', 1);
    await waitFor(() => expect(sut.lastFrame()).toContain(link));

    await act(() => sut.stdin.write(ESCAPE));

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Log in to a Confidence account');
      expect(sut.lastFrame()).not.toContain(link);
    });
  });

  it('prompts again if the session changes before confirmation', async () => {
    using _auth = prepareAuthTokens('valid');
    using sut = renderScreen(<AuthenticateScreen />, testOpts);
    await waitFor(() => expect(sut.lastFrame()).toContain('Use existing account'));

    stubEnv('CONFIDENCE_TOKEN', buildTestJwt({ email: 'different@example.com' }));
    await choose(sut, 'Use existing account');

    await waitFor(() => expect(sut.lastFrame()).toContain('Your session expired or changed'));
  });

  it('allows retrying after a failed login without displaying server errors', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    const failure = () => HttpResponse.json({ message: 'internal details' }, { status: 500 });
    server.use(http.post(authorize, failure, { once: true }));
    using sut = renderScreen(<AuthenticateScreen />, testOpts);
    await choose(sut, 'Log in to a Confidence account');
    await waitFor(() => expect(sut.lastFrame()).toContain('Try again'));
    expect(sut.lastFrame()).not.toContain('internal details');

    // Act
    await choose(sut, 'Try again');
    await choose(sut, 'Log in to a Confidence account');

    // Assert
    await waitFor(() => expect(sut.lastFrame()).toContain('Authenticated as accounts/test'));
  });

  it('simulates signup in dry-run mode', async () => {
    using _auth = prepareAuthTokens('none');
    using sut = renderApp({ ...testOpts, dryRun: true });

    await choose(sut, 'Create a new workspace', 1);

    await waitFor(() => expect(sut.lastFrame()).toContain('Code: DRY-RUN'));
    await waitFor(() => expect(sut.lastFrame()).toContain('Create your workspace'));
    expect(readCredentials()).toBeNull();
  });
});
