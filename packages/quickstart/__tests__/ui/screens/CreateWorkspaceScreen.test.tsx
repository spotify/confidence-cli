import { describe, it, expect, mock, beforeEach } from 'bun:test';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { buildTestJwt } from '@spotify-confidence/testing/auth';
import {
  accountCreated,
  accountRefused,
  approveDeviceLogin,
  AUTH_URL,
  captureAccountCreation,
  http,
  server,
  userinfoResponse,
} from '@spotify-confidence/testing';
import {
  CREDENTIALS_FILE,
  JWT_CLAIMS,
} from '@spotify-confidence/shared-kernel';
import { getConfigDir, type SignupIdentity } from '@spotify-confidence/core';

const { act, renderApp, createProjectDir, ENTER, ESCAPE, waitFor } =
  await import('../testing-framework/index.js');
const { ScreenId } = await import('#ui/lib/session.js');

const SIGNED_UP = { status: 'pending', mode: 'signup' } as const;

beforeEach(() => {
  approveDeviceLogin(buildTestJwt({ [JWT_CLAIMS.accountName]: 'accounts/acme-x1' }));
});

function onboardingApi(...responses: Parameters<typeof captureAccountCreation>) {
  const capture = captureAccountCreation(...responses);
  server.use(userinfoResponse('jane@acme.com'), capture.handler);
  return capture;
}

function renderWorkspaceScreen(signup: SignupIdentity = { token: buildTestJwt() }) {
  const project = createProjectDir();
  const sut = renderApp({
    screen: ScreenId.CreateWorkspace,
    dir: project.path,
    ide: 'cursor',
    authState: SIGNED_UP,
    signup,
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
  it('creates the workspace from the name and region, then continues the wizard', async () => {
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
      expect(sut.lastFrame()).toContain('Select agent to set up');
    });
  });

  it('signs in to the workspace the user is already in, also after a failed save', async () => {
    // Arrange
    const capture = onboardingApi(accountCreated('acme-x1'));
    using sut = renderWorkspaceScreen({
      token: buildTestJwt(),
      existingWorkspace: 'accounts/opal',
    });
    const blocker = join(getConfigDir(), CREDENTIALS_FILE);
    rmSync(blocker, { force: true });
    mkdirSync(blocker);
    await answer(sut, "You're already in accounts/opal", '');
    await waitFor(() => expect(sut.lastFrame()).toContain("Couldn't save your session"));

    // Act
    rmSync(blocker, { recursive: true });
    await answer(sut, 'Workspace setup failed', '');

    // Assert
    await waitFor(() => expect(sut.lastFrame()).toContain('Select agent to set up'));
    expect(capture.requests).toHaveLength(0);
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
      expect(sut.lastFrame()).toContain("Couldn't create your workspace");
      expect(sut.lastFrame()).toContain('Your account is under review');
      expect(sut.lastFrame()).toContain('Try again');
    });
  });

  it('asks the user to try again when the browser sign-in picks another workspace', async () => {
    onboardingApi(accountCreated('acme'));
    using sut = renderWorkspaceScreen();

    await fillDetails(sut);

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
