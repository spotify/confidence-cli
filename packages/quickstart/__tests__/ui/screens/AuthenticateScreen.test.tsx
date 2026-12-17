import { describe, it, expect, mock } from 'bun:test';
import { countryCheck, server, tokenError, tokenResponse } from '@spotify-confidence/testing';
import { mocked } from '@spotify-confidence/testing/mocks';

// Mocking `authenticate` because it opens
// a real browser and starts a local HTTP server.
const realCore = { ...(await import('@spotify-confidence/core')) };
mock.module('@spotify-confidence/core', () => {
  const actual = realCore;
  return {
    ...actual,
    track: mock(),
    authenticate: mock().mockResolvedValue({
      accessToken: 'test-token',
      refreshToken: 'test-refresh',
      region: 'EU' as const,
      workspace: 'test@example.com',
    }),
  };
});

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
const { AuthenticateScreen } = await import('#ui/screens/authenticate/index.js');
const { AUTH_COPY } = await import('#ui/lib/auth-copy.js');
const { ScreenId } = await import('#ui/lib/session.js');

const testOpts = { screen: ScreenId.Authenticate };

describe('AuthenticateScreen', () => {
  it('renders title', async () => {
    using _auth = prepareAuthTokens('none');
    using sut = renderScreen(<AuthenticateScreen />, testOpts);

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Log in to Confidence');
    });
  });

  describe('when no existing token', () => {
    it('shows sign-in option', async () => {
      using _auth = prepareAuthTokens('none');
      using sut = renderScreen(<AuthenticateScreen />, testOpts);

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Log in to a Confidence account');
      });
    });

    it('authenticates and auto-advances on sign in', async () => {
      using _auth = prepareAuthTokens('none');
      using project = createProjectDir();
      using sut = renderApp({
        screen: ScreenId.Authenticate,
        dir: project.path,
        ide: 'cursor',
      });

      await act(() => sut.stdin.write(ENTER));

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Authenticated');
        expect(sut.lastFrame()).toContain('test@example.com');
      });

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Select agent to set up');
      });
    });

    it('shows authenticated state after sign in', async () => {
      using _auth = prepareAuthTokens('none');
      using sut = renderScreen(<AuthenticateScreen />, testOpts);

      await act(() => sut.stdin.write(ENTER));

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Authenticated');
      });
    });
  });

  describe('when creating a new account', () => {
    it('offers a sign-up option next to log in', async () => {
      using _auth = prepareAuthTokens('none');
      using sut = renderScreen(<AuthenticateScreen />, testOpts);

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Create a new Confidence account');
      });
    });

    it('starts the browser flow in signup mode and shows sign-up copy', async () => {
      // Arrange
      using _auth = prepareAuthTokens('none');
      const { authenticate } = await import('@spotify-confidence/core');
      mocked(authenticate).mockClear();
      mocked(authenticate).mockReturnValueOnce(new Promise(() => {}));
      using sut = renderScreen(<AuthenticateScreen />, testOpts);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Create a new Confidence account');
      });

      // Act
      sut.stdin.write(ARROW_DOWN);
      sut.stdin.write(ENTER);

      // Assert
      await waitFor(() => {
        expect(mocked(authenticate)).toHaveBeenCalledWith(
          expect.objectContaining({ mode: 'signup' }),
        );
        expect(sut.lastFrame()).toContain(AUTH_COPY.signup.title);
        expect(sut.lastFrame()).toContain(AUTH_COPY.signup.spinner);
        expect(sut.lastFrame()).toContain(AUTH_COPY.signup.stepLabel);
        expect(sut.lastFrame()).not.toContain(AUTH_COPY.login.title);
      });
    });

    it('continues to workspace creation and keeps the sign-up step label', async () => {
      // Arrange
      using _auth = prepareAuthTokens('none');
      using project = createProjectDir();
      using sut = renderApp({
        screen: ScreenId.Authenticate,
        dir: project.path,
        ide: 'cursor',
      });
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Create a new Confidence account');
      });

      // Act
      sut.stdin.write(ARROW_DOWN);
      sut.stdin.write(ENTER);

      // Assert
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Create your workspace');
        expect(sut.lastFrame()).toContain(AUTH_COPY.signup.stepLabel);
        expect(sut.lastFrame()).not.toContain(AUTH_COPY.login.title);
      });
    });

    it('goes back to log-in labels after cancelling sign-up', async () => {
      // Arrange
      using _auth = prepareAuthTokens('none');
      const { authenticate, AuthCancelledError } = await import('@spotify-confidence/core');
      mocked(authenticate).mockImplementationOnce(
        ({ signal }: { signal?: AbortSignal }) =>
          new Promise((_, reject) =>
            signal?.addEventListener('abort', () => reject(new AuthCancelledError())),
          ),
      );
      using sut = renderScreen(<AuthenticateScreen />, testOpts);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Create a new Confidence account');
      });
      sut.stdin.write(ARROW_DOWN);
      sut.stdin.write(ENTER);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain(AUTH_COPY.signup.spinner);
      });

      const { track } = await import('@spotify-confidence/core');
      mocked(track).mockClear();

      // Act
      sut.stdin.write(ESCAPE);

      // Assert
      await waitFor(() => {
        expect(sut.lastFrame()).toContain(AUTH_COPY.login.title);
        expect(sut.lastFrame()).not.toContain(AUTH_COPY.signup.stepLabel);
      });
      expect(mocked(track)).toHaveBeenCalledWith({
        step: 'authenticate.signup.result',
        action: 'aborted',
      });
    });

    it('stops before the browser when sign-up is not available in the country', async () => {
      // Arrange
      using _auth = prepareAuthTokens('none');
      server.use(countryCheck(false));
      const { authenticate } = await import('@spotify-confidence/core');
      mocked(authenticate).mockClear();
      using sut = renderScreen(<AuthenticateScreen />, testOpts);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Create a new Confidence account');
      });

      // Act
      sut.stdin.write(ARROW_DOWN);
      sut.stdin.write(ENTER);

      // Assert
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Try again');
      });
      expect(mocked(authenticate)).not.toHaveBeenCalled();
    });

    it('shows the signed-up state after sign-up', async () => {
      using _auth = prepareAuthTokens('none');
      using sut = renderScreen(<AuthenticateScreen />, testOpts);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Create a new Confidence account');
      });

      sut.stdin.write(ARROW_DOWN);
      sut.stdin.write(ENTER);

      await waitFor(() => {
        expect(sut.lastFrame()).toContain(AUTH_COPY.signup.done(null));
      });
    });

    it('can be chosen instead of an existing account', async () => {
      // Arrange
      using _auth = prepareAuthTokens();
      const { authenticate } = await import('@spotify-confidence/core');
      mocked(authenticate).mockClear();
      using sut = renderScreen(<AuthenticateScreen />, testOpts);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Create a new account');
      });

      // Act
      sut.stdin.write(ARROW_DOWN);
      sut.stdin.write(ARROW_DOWN);
      sut.stdin.write(ENTER);

      // Assert
      await waitFor(() => {
        expect(mocked(authenticate)).toHaveBeenCalledWith(
          expect.objectContaining({ mode: 'signup' }),
        );
      });
    });
  });

  describe('when existing token is found', () => {
    it('shows existing account options', async () => {
      using _auth = prepareAuthTokens();

      using sut = renderScreen(<AuthenticateScreen />, testOpts);

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('existing@example.com');
        expect(sut.lastFrame()).toContain('Use existing account');
      });
    });

    it('refreshes token when confirming existing account', async () => {
      // Arrange
      using _auth = prepareAuthTokens('with-refresh');

      server.use(
        tokenResponse(buildTestJwt({ email: 'existing@example.com' }), 'new-refresh-token'),
      );

      using sut = renderScreen(<AuthenticateScreen />, testOpts);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Use existing account');
      });

      // Act
      await act(() => sut.stdin.write(ENTER));

      // Assert
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Authenticated');
      });
    });

    it('falls back to sign-in when token refresh fails', async () => {
      // Arrange
      using _auth = prepareAuthTokens('with-refresh');

      server.use(tokenError(401));

      using sut = renderScreen(<AuthenticateScreen />, testOpts);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Use existing account');
      });

      // Act
      await act(() => sut.stdin.write(ENTER));

      // Assert
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('session expired');
        expect(sut.lastFrame()).toContain('Log in to a Confidence account');
      });
    });
  });

  describe('when authentication fails', () => {
    it('shows failure message with retry option', async () => {
      using _auth = prepareAuthTokens('none');
      const { authenticate } = await import('@spotify-confidence/core');
      mocked(authenticate).mockRejectedValueOnce(new Error('Network error'));

      using sut = renderScreen(<AuthenticateScreen />, testOpts);

      await act(() => sut.stdin.write(ENTER));

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('failed');
        expect(sut.lastFrame()).toContain('Try again');
      });
    });

    it('allows retrying after failure', async () => {
      // Arrange
      using _auth = prepareAuthTokens('none');
      const { authenticate } = await import('@spotify-confidence/core');
      mocked(authenticate)
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce({
          accessToken: 'retry-token',
          refreshToken: 'retry-refresh',
          region: 'EU' as const,
          workspace: 'retry@example.com',
        });

      using sut = renderScreen(<AuthenticateScreen />, testOpts);

      // Trigger first attempt (fails)
      await act(() => sut.stdin.write(ENTER));

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Try again');
      });

      // Act — retry (succeeds)
      await act(() => sut.stdin.write(ENTER));

      // Assert
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Log in to a Confidence account');
      });
    });
  });
});
