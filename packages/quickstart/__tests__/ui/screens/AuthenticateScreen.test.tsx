import { http, HttpResponse } from 'msw';
import { server } from '@spotify-confidence/testing';
import {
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
import { AuthenticateScreen } from '@ui/screens/authenticate/index.js';
import { ScreenId } from '@spotify-confidence/core';

// Mocking `authenticate` because it opens
// a real browser and starts a local HTTP server.
vi.mock('@spotify-confidence/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@spotify-confidence/core')>();
  return {
    ...actual,
    track: vi.fn(),
    authenticate: vi.fn().mockResolvedValue({
      accessToken: 'test-token',
      refreshToken: 'test-refresh',
      region: 'EU' as const,
      workspace: 'test@example.com',
    }),
  };
});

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

      sut.stdin.write(ENTER);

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

      sut.stdin.write(ENTER);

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
      vi.mocked(authenticate).mockClear();
      vi.mocked(authenticate).mockReturnValueOnce(new Promise(() => {}));
      using sut = renderScreen(<AuthenticateScreen />, testOpts);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Create a new Confidence account');
      });

      // Act
      sut.stdin.write(ARROW_DOWN);
      sut.stdin.write(ENTER);

      // Assert
      await waitFor(() => {
        expect(vi.mocked(authenticate)).toHaveBeenCalledWith(
          expect.objectContaining({ mode: 'signup' }),
        );
        expect(sut.lastFrame()).toContain('Create your Confidence account');
        expect(sut.lastFrame()).toContain('Waiting for browser sign-up');
        expect(sut.lastFrame()).toContain('Create Confidence account');
        expect(sut.lastFrame()).not.toContain('Log in to Confidence');
      });
    });

    it('keeps the sign-up step label on the following screen', async () => {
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
        expect(sut.lastFrame()).toContain('Select agent to set up');
        expect(sut.lastFrame()).toContain('Create Confidence account');
        expect(sut.lastFrame()).not.toContain('Log in to Confidence');
      });
    });

    it('goes back to log-in labels after cancelling sign-up', async () => {
      // Arrange
      using _auth = prepareAuthTokens('none');
      const { authenticate } = await import('@spotify-confidence/core');
      vi.mocked(authenticate).mockImplementationOnce(
        ({ signal }) =>
          new Promise((_, reject) =>
            signal?.addEventListener('abort', () => reject(new Error('Authentication cancelled'))),
          ),
      );
      using sut = renderScreen(<AuthenticateScreen />, testOpts);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Create a new Confidence account');
      });
      sut.stdin.write(ARROW_DOWN);
      sut.stdin.write(ENTER);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Waiting for browser sign-up');
      });

      const { track } = await import('@spotify-confidence/core');
      vi.mocked(track).mockClear();

      // Act
      sut.stdin.write(ESCAPE);

      // Assert
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Log in to Confidence');
        expect(sut.lastFrame()).not.toContain('Create Confidence account');
      });
      expect(vi.mocked(track)).toHaveBeenCalledWith({
        step: 'authenticate.signup.result',
        action: 'aborted',
      });
    });

    it('shows account-created state after sign-up', async () => {
      using _auth = prepareAuthTokens('none');
      using sut = renderScreen(<AuthenticateScreen />, testOpts);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Create a new Confidence account');
      });

      sut.stdin.write(ARROW_DOWN);
      sut.stdin.write(ENTER);

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Account created. Authenticated as test@example.com');
      });
    });

    it('can be chosen instead of an existing account', async () => {
      // Arrange
      using _auth = prepareAuthTokens();
      const { authenticate } = await import('@spotify-confidence/core');
      vi.mocked(authenticate).mockClear();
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
        expect(vi.mocked(authenticate)).toHaveBeenCalledWith(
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
        http.post('https://auth.confidence.dev/oauth/token', () =>
          HttpResponse.json({
            access_token: buildTestJwt({ email: 'existing@example.com' }),
            refresh_token: 'new-refresh-token',
            token_type: 'Bearer',
            expires_in: 86400,
          }),
        ),
      );

      using sut = renderScreen(<AuthenticateScreen />, testOpts);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Use existing account');
      });

      // Act
      sut.stdin.write(ENTER);

      // Assert
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Authenticated');
      });
    });

    it('falls back to sign-in when token refresh fails', async () => {
      // Arrange
      using _auth = prepareAuthTokens('with-refresh');

      server.use(
        http.post(
          'https://auth.confidence.dev/oauth/token',
          () => new HttpResponse(null, { status: 401 }),
        ),
      );

      using sut = renderScreen(<AuthenticateScreen />, testOpts);
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Use existing account');
      });

      // Act
      sut.stdin.write(ENTER);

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
      vi.mocked(authenticate).mockRejectedValueOnce(new Error('Network error'));

      using sut = renderScreen(<AuthenticateScreen />, testOpts);

      sut.stdin.write(ENTER);

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('failed');
        expect(sut.lastFrame()).toContain('Try again');
      });
    });

    it('allows retrying after failure', async () => {
      // Arrange
      using _auth = prepareAuthTokens('none');
      const { authenticate } = await import('@spotify-confidence/core');
      vi.mocked(authenticate)
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce({
          accessToken: 'retry-token',
          refreshToken: 'retry-refresh',
          region: 'EU' as const,
          workspace: 'retry@example.com',
        });

      using sut = renderScreen(<AuthenticateScreen />, testOpts);

      // Trigger first attempt (fails)
      sut.stdin.write(ENTER);

      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Try again');
      });

      // Act — retry (succeeds)
      sut.stdin.write(ENTER);

      // Assert
      await waitFor(() => {
        expect(sut.lastFrame()).toContain('Log in to a Confidence account');
      });
    });
  });
});
