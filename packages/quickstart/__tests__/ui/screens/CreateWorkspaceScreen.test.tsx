import {
  accountCreated,
  captureAccountCreation,
  http,
  HttpResponse,
  loginIdAvailability,
  server,
  userinfoResponse,
} from '@spotify-confidence/testing';
import {
  act,
  renderApp,
  createProjectDir,
  ENTER,
  ESCAPE,
  waitFor,
} from '../testing-framework/index.js';
import { ONBOARDING_BASE_URL } from '@spotify-confidence/shared-kernel';
import { ScreenId } from '@ui/lib/session.js';

// Mocking `authenticate` because it opens
// a real browser and starts a local HTTP server.
vi.mock('@spotify-confidence/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@spotify-confidence/core')>();
  return {
    ...actual,
    track: vi.fn(),
    authenticate: vi.fn().mockResolvedValue({
      accessToken: 'workspace-token',
      refreshToken: 'workspace-refresh',
      region: 'EU' as const,
      workspace: 'jane@acme.com',
    }),
  };
});

const SIGNED_UP = { status: 'authenticated', token: 'signup-token', mode: 'signup' } as const;

function onboardingApi(...responses: Parameters<typeof captureAccountCreation>) {
  const capture = captureAccountCreation(...responses);
  server.use(loginIdAvailability(['taken']), userinfoResponse('jane@acme.com'), capture.handler);
  return capture;
}

function renderWorkspaceScreen() {
  const project = createProjectDir();
  const sut = renderApp({
    screen: ScreenId.CreateWorkspace,
    dir: project.path,
    ide: 'cursor',
    authState: SIGNED_UP,
  });
  return Object.assign(sut, {
    [Symbol.dispose]() {
      sut.unmount();
      project[Symbol.dispose]();
    },
  });
}

async function answer(sut: ReturnType<typeof renderWorkspaceScreen>, prompt: string, keys: string) {
  await waitFor(() => {
    expect(sut.lastFrame()).toContain(prompt);
  });
  if (keys) {
    await act(() => sut.stdin.write(keys));
    await waitFor(() => {
      expect(sut.lastFrame()).toContain(keys);
    });
  }
  await act(() => sut.stdin.write(ENTER));
}

async function fillDetails(sut: ReturnType<typeof renderWorkspaceScreen>, loginId = '') {
  await answer(sut, 'Workspace name', loginId);
  await answer(sut, 'Display name', 'Acme');
  await answer(sut, 'Where should your data be stored?', '');
  await answer(sut, 'How should your team log in?', '');
}

describe('CreateWorkspaceScreen', () => {
  it('suggests a workspace name from the sign-up email', async () => {
    onboardingApi(accountCreated('jane'));
    using sut = renderWorkspaceScreen();

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('jane');
    });
  });

  it('creates the workspace with the suggested name and the sign-up email as admin', async () => {
    // Arrange
    const capture = onboardingApi(accountCreated('jane'));
    using sut = renderWorkspaceScreen();

    // Act
    await fillDetails(sut);

    // Assert
    await waitFor(() => {
      expect(capture.requests).toEqual([
        {
          account: expect.objectContaining({
            loginId: 'jane',
            displayName: 'Acme',
            region: 'REGION_EU',
            adminEmail: 'jane@acme.com',
          }),
        },
      ]);
    });
  });

  it('signs in to the new workspace and continues the wizard', async () => {
    // Arrange
    onboardingApi(accountCreated('jane'));
    const { authenticate } = await import('@spotify-confidence/core');
    vi.mocked(authenticate).mockClear();
    using sut = renderWorkspaceScreen();

    // Act
    await fillDetails(sut);

    // Assert
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Select agent to set up');
    });
    expect(vi.mocked(authenticate)).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'login', organization: 'jane' }),
    );
  });

  it('rejects a taken workspace name before asking for more details', async () => {
    onboardingApi(accountCreated('jane'));
    using sut = renderWorkspaceScreen();

    await answer(sut, 'Workspace name', 'taken');

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('"taken" is taken. Choose another.');
    });
  });

  it('asks for another name when it was taken during creation', async () => {
    // Arrange
    const capture = onboardingApi(
      { status: 409, body: { message: 'Login ID taken' } },
      accountCreated('jane-acme'),
    );
    using sut = renderWorkspaceScreen();

    // Act
    await fillDetails(sut);
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('That workspace name was just taken');
    });
    await answer(sut, 'Workspace name', 'jane-acme');

    // Assert
    await waitFor(() => {
      expect(capture.requests).toHaveLength(2);
    });
    expect(capture.requests[1]).toEqual({
      account: expect.objectContaining({ loginId: 'jane-acme', displayName: 'Acme' }),
    });
  });

  it('asks for a work email when the admin email is rejected', async () => {
    // Arrange
    const capture = onboardingApi(
      { status: 400, body: { message: 'Please use a work email' } },
      accountCreated('jane'),
    );
    using sut = renderWorkspaceScreen();

    // Act
    await fillDetails(sut);
    await answer(sut, 'Admin email', 'jane@acme.io');

    // Assert
    await waitFor(() => {
      expect(capture.requests[1]).toEqual({
        account: expect.objectContaining({ adminEmail: 'jane@acme.io' }),
      });
    });
  });

  it('retries after the user verifies their email', async () => {
    // Arrange
    const capture = onboardingApi(
      { status: 400, body: { code: 9, message: 'Email must be verified' } },
      accountCreated('jane'),
    );
    using sut = renderWorkspaceScreen();

    // Act
    await fillDetails(sut);
    await answer(sut, "I've verified my email", '');

    // Assert
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Select agent to set up');
    });
    expect(capture.requests).toHaveLength(2);
  });

  it('offers a retry when the workspace cannot be created', async () => {
    onboardingApi({ status: 400, body: { message: 'Bad display name' } });
    using sut = renderWorkspaceScreen();

    await fillDetails(sut);

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('The workspace details were rejected: Bad display name');
      expect(sut.lastFrame()).toContain('Try again');
    });
  });

  it('offers a retry when creating the workspace throws', async () => {
    onboardingApi();
    server.use(http.post(`${ONBOARDING_BASE_URL}/v1/accounts`, () => new HttpResponse('not json')));
    using sut = renderWorkspaceScreen();

    await fillDetails(sut);

    await waitFor(() => {
      expect(sut.lastFrame()).toContain("Couldn't create your workspace");
      expect(sut.lastFrame()).toContain('Try again');
    });
  });

  it('lets the user cancel signing in and try again without re-creating', async () => {
    // Arrange
    const capture = onboardingApi(accountCreated('jane'));
    const { authenticate, AuthCancelledError } = await import('@spotify-confidence/core');
    vi.mocked(authenticate).mockImplementationOnce(
      ({ signal }) =>
        new Promise((_, reject) =>
          signal?.addEventListener('abort', () => reject(new AuthCancelledError())),
        ),
    );
    using sut = renderWorkspaceScreen();
    await fillDetails(sut);
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Logging in to your new workspace');
    });

    // Act
    await act(() => sut.stdin.write(ESCAPE));
    await answer(sut, 'Log in to it to continue', '');

    // Assert
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Select agent to set up');
    });
    expect(capture.requests).toHaveLength(1);
  });
});
