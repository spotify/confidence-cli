import { buildTestJwt } from '@spotify-confidence/testing/auth';
import {
  accountCreated,
  accountRefused,
  approveDeviceLogin,
  AUTH_URL,
  captureAccountCreation,
  http,
  HttpResponse,
  server,
  userinfoResponse,
} from '@spotify-confidence/testing';
import {
  act,
  renderApp,
  createProjectDir,
  ARROW_DOWN,
  ENTER,
  ESCAPE,
  waitFor,
} from '../testing-framework/index.js';
import {
  JWT_CLAIMS,
  ONBOARDING_ACCOUNTS_PATH,
  ONBOARDING_BASE_URL,
} from '@spotify-confidence/shared-kernel';
import { ScreenId } from '@ui/lib/session.js';

vi.mock('@spotify-confidence/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@spotify-confidence/core')>()),
  track: vi.fn(),
}));

const SIGNED_UP = { status: 'pending', mode: 'signup' } as const;

beforeEach(() => {
  approveDeviceLogin(buildTestJwt({ [JWT_CLAIMS.accountName]: 'accounts/acme-x1' }));
});

function onboardingApi(...responses: Parameters<typeof captureAccountCreation>) {
  const capture = captureAccountCreation(...responses);
  server.use(userinfoResponse('jane@acme.com'), capture.handler);
  return capture;
}

function renderWorkspaceScreen(signupToken = buildTestJwt()) {
  const project = createProjectDir();
  const sut = renderApp({
    screen: ScreenId.CreateWorkspace,
    dir: project.path,
    ide: 'cursor',
    authState: SIGNED_UP,
    signupToken,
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

async function fillDetails(sut: ReturnType<typeof renderWorkspaceScreen>) {
  await answer(sut, 'Workspace name', 'Acme');
  await answer(sut, "Your company's website", '');
  await answer(sut, 'Where should your data be stored?', '');
}

describe('CreateWorkspaceScreen', () => {
  it('creates the workspace from the name and region', async () => {
    // Arrange
    const capture = onboardingApi(accountCreated('acme-x1'));
    using sut = renderWorkspaceScreen();

    // Act
    await fillDetails(sut);

    // Assert
    await waitFor(() => {
      expect(capture.requests).toEqual([
        {
          account: expect.objectContaining({
            displayName: 'Acme',
            region: 'REGION_EU',
            companyWebsite: 'acme.com',
          }),
        },
      ]);
    });
  });

  it('offers the workspace the signup sign-in picked and signs in to it', async () => {
    // Arrange
    const capture = onboardingApi(accountCreated('acme-x1'));
    using sut = renderWorkspaceScreen(
      buildTestJwt({ [JWT_CLAIMS.accountName]: 'accounts/opal-palm' }),
    );

    // Act
    await answer(sut, "You're already in accounts/opal-palm", '');

    // Assert
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Select agent to set up');
    });
    expect(capture.requests).toHaveLength(0);
  });

  it('creates a new workspace when the user declines the one the sign-in picked', async () => {
    // Arrange
    const capture = onboardingApi(accountCreated('acme-x1'));
    using sut = renderWorkspaceScreen(
      buildTestJwt({ [JWT_CLAIMS.accountName]: 'accounts/opal-palm' }),
    );
    await waitFor(() => expect(sut.lastFrame()).toContain("You're already in accounts/opal-palm"));
    await act(() => sut.stdin.write(ARROW_DOWN));
    await act(() => sut.stdin.write(ENTER));

    // Act
    await fillDetails(sut);

    // Assert
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Select agent to set up');
    });
    expect(capture.requests).toHaveLength(1);
  });

  it('signs in to the new workspace and continues the wizard', async () => {
    // Arrange
    onboardingApi(accountCreated('acme-x1'));
    using sut = renderWorkspaceScreen();

    // Act
    await fillDetails(sut);

    // Assert
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Select agent to set up');
    });
  });

  it('rejects an invalid workspace name', async () => {
    onboardingApi(accountCreated('acme'));
    using sut = renderWorkspaceScreen();

    await answer(sut, 'Workspace name', '1 Bad');

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('3-21 characters');
    });
  });

  it('asks the user to verify their email before creating the workspace', async () => {
    // Arrange
    const capture = onboardingApi(accountCreated('acme'));
    server.use(userinfoResponse('jane@acme.com', false));
    using sut = renderWorkspaceScreen();
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Verify your email');
    });
    server.use(userinfoResponse('jane@acme.com', true));

    // Act
    await answer(sut, "I've verified my email", '');
    await fillDetails(sut);

    // Assert
    await waitFor(() => {
      expect(capture.requests).toHaveLength(1);
    });
  });

  it('explains a refused account and offers a retry', async () => {
    onboardingApi(accountRefused('ACCOUNT_UNDER_REVIEW'));
    using sut = renderWorkspaceScreen();

    await fillDetails(sut);

    await waitFor(() => {
      expect(sut.lastFrame()).toContain('Your account is under review');
      expect(sut.lastFrame()).toContain('Try again');
    });
  });

  it('offers a retry when creating the workspace throws', async () => {
    onboardingApi();
    server.use(
      http.post(
        `${ONBOARDING_BASE_URL}${ONBOARDING_ACCOUNTS_PATH}`,
        () => new HttpResponse('not json'),
      ),
    );
    using sut = renderWorkspaceScreen();

    await fillDetails(sut);

    await waitFor(() => {
      expect(sut.lastFrame()).toContain("Couldn't create your workspace");
      expect(sut.lastFrame()).toContain('Try again');
    });
  });

  it('asks the user to try again when the browser sign-in picks another workspace', async () => {
    // Arrange
    onboardingApi(accountCreated('acme'));
    using sut = renderWorkspaceScreen();

    // Act
    await fillDetails(sut);

    // Assert
    await waitFor(() => {
      expect(sut.lastFrame()).toContain('not Acme. Pick Acme.');
      expect(sut.lastFrame()).toContain('Try again');
    });
  });

  it('lets the user cancel signing in and try again without re-creating', async () => {
    // Arrange
    const capture = onboardingApi(accountCreated('acme-x1'));
    server.use(http.post(AUTH_URL, () => new Promise<never>(() => {}), { once: true }));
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
