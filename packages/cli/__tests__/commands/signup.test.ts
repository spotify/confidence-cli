import { describe, it, expect, afterEach, mock } from 'bun:test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  accountCreated,
  accountRefused,
  captureAccountCreation,
  countryCheck,
  http,
  server,
  userinfoResponse,
} from '@spotify-confidence/testing';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import type { AuthResult } from '@spotify-confidence/core';
import { stubEnv } from '@spotify-confidence/testing/mocks';

type AuthOpts = { mode: string; profile?: string; organization?: string; signal?: AbortSignal };
type PromptConfig = { message: string; default?: string; validate?: (v: string) => unknown };

const mockAuthenticate = mock<(opts: AuthOpts) => Promise<AuthResult>>();
const mockConfirm = mock<(config: PromptConfig) => Promise<boolean>>();
const mockInput = mock<(config: PromptConfig) => Promise<string>>();
const mockSelect = mock<(config: PromptConfig) => Promise<string>>();
const mockTrack = mock();

mock.module('@inquirer/confirm', () => ({ default: (c: PromptConfig) => mockConfirm(c) }));
mock.module('@inquirer/input', () => ({ default: (c: PromptConfig) => mockInput(c) }));
mock.module('@inquirer/select', () => ({ default: (c: PromptConfig) => mockSelect(c) }));
const realCore = { ...(await import('@spotify-confidence/core')) };
mock.module('@spotify-confidence/core', () => {
  const actual = realCore;
  return {
    ...actual,
    authenticate: (opts: AuthOpts) => mockAuthenticate(opts),
    getTelemetry: () => ({ track: mockTrack, updateRegion: mock(), flush: mock() }),
  };
});

const { ONBOARDING_ACCOUNTS_PATH, ONBOARDING_BASE_URL } =
  await import('@spotify-confidence/shared-kernel');
const { AuthCancelledError, getConfigDir } = await import('@spotify-confidence/core');
const { captureOutput } = await import('../helpers/capture.js');
const { runCli: run } = await import('../helpers/run-command.js');
const { simulateTTY } = await import('../helpers/simulate-tty.js');

const SIGNUP_AUTH: AuthResult = { accessToken: buildTestJwt({}), region: 'EU' };
const LOGIN_AUTH: AuthResult = {
  accessToken: buildTestJwt({ org_id: 'org_acme' }),
  region: 'EU',
  workspace: 'acme',
};

function workspaceFlags(overrides: Record<string, string> = {}): string[] {
  const values = { 'display-name': 'Acme', region: 'EU' };
  return Object.entries({ ...values, ...overrides }).flatMap(([flag, value]) => [
    `--${flag}`,
    value,
  ]);
}

function browserSucceeds() {
  mockAuthenticate.mockImplementation(async ({ mode }) =>
    mode === 'signup' ? SIGNUP_AUTH : LOGIN_AUTH,
  );
}

function onboardingApi(...responses: Parameters<typeof captureAccountCreation>) {
  const capture = captureAccountCreation(...responses);
  server.use(userinfoResponse('jane@acme.com'), capture.handler);
  return capture;
}

function trackedActions() {
  return mockTrack.mock.calls
    .map(([event]) => event as { step: string; action: string })
    .filter((event) => event.step === 'signup.result')
    .map((event) => event.action);
}

/** Answers prompts by matching their message. */
function answerPrompts(answers: Record<string, string | boolean>) {
  const answer = ({ message, default: fallback }: PromptConfig) => {
    const key = Object.keys(answers).find((k) => message.includes(k));
    return Promise.resolve(key === undefined ? fallback : answers[key]);
  };
  mockInput.mockImplementation(answer as never);
  mockSelect.mockImplementation(answer as never);
  mockConfirm.mockImplementation(answer as never);
}

afterEach(() => {
  mockAuthenticate.mockReset();
  mockConfirm.mockReset();
  mockInput.mockReset();
  mockSelect.mockReset();
  mockTrack.mockReset();
  process.exitCode = undefined;
});

describe('signup without a terminal', () => {
  it('creates the workspace and logs in to the name the backend chose', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    const capture = onboardingApi(accountCreated('acme-x1'));
    browserSucceeds();

    // Act
    await run(['signup', ...workspaceFlags(), '--admin-email', 'ops@acme.com']);

    // Assert
    expect(capture.requests).toEqual([
      {
        account: {
          displayName: 'Acme',
          region: 'REGION_EU',
          adminEmail: 'ops@acme.com',
          authConnections: [{ googleAuthConnection: {} }, { passwordAuthConnection: {} }],
        },
      },
    ]);
    expect(mockAuthenticate).toHaveBeenLastCalledWith(
      expect.objectContaining({ mode: 'login', organization: 'acme-x1' }),
    );
    expect(output.stdout).toContain('Workspace Acme (acme-x1) is ready.');
    expect(output.stdout).toContain('Logged in as jane@acme.com');
    expect(trackedActions()).toEqual(['completed']);
  });

  it('logs in with the chosen profile', async () => {
    using _auth = prepareAuthTokens('none');
    using _output = captureOutput();
    onboardingApi(accountCreated('acme'));
    browserSucceeds();

    await run(['signup', ...workspaceFlags(), '--profile', 'staging']);

    expect(mockAuthenticate.mock.calls.map(([opts]) => opts)).toEqual([
      expect.objectContaining({ mode: 'signup' }),
      expect.objectContaining({ mode: 'login', organization: 'acme', profile: 'staging' }),
    ]);
  });

  it('lists the missing flags before opening the browser', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['signup']);

    expect(output.stderr).toContain('--display-name is required without a terminal');
    expect(output.stderr).toContain('--region is required without a terminal');
    expect(mockAuthenticate).not.toHaveBeenCalled();
  });

  it('rejects an invalid workspace name before opening the browser', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['signup', ...workspaceFlags({ 'display-name': '1 Bad' })]);

    expect(output.stderr).toContain('--display-name: 3-21 characters');
    expect(mockAuthenticate).not.toHaveBeenCalled();
  });

  it('stops before the browser when sign-up is not available in the country', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    server.use(countryCheck(false));

    await run(['signup', ...workspaceFlags()]);

    expect(output.stderr).toContain("isn't available in your country");
    expect(mockAuthenticate).not.toHaveBeenCalled();
  });

  it('stops when the email is not verified', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    const capture = onboardingApi(accountCreated('acme'));
    server.use(userinfoResponse('jane@acme.com', false));
    browserSucceeds();

    await run(['signup', ...workspaceFlags()]);

    expect(output.stderr).toContain('Your email address is not verified yet');
    expect(capture.requests).toHaveLength(0);
  });

  it.each([
    [accountRefused('ACCOUNT_ALREADY_EXISTS'), 'You already have a Confidence account'],
    [accountRefused('ACCOUNT_UNDER_REVIEW'), 'Your account is under review'],
    [{ status: 400, body: { message: 'Please use a work email' } }, 'requires a work email'],
  ] as const)('explains a refused account and does not log in', async (response, text) => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    onboardingApi(response);
    browserSucceeds();

    await run(['signup', ...workspaceFlags()]);

    expect(output.stderr).toContain(text);
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
    expect(trackedActions()).toEqual(['failed']);
    expect(process.exitCode).toBe(1);
  });

  it('reports a browser flow error', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    onboardingApi(accountCreated('acme'));
    mockAuthenticate.mockRejectedValue(new Error('access_denied'));

    await run(['signup', ...workspaceFlags()]);

    expect(output.stderr).toContain('Sign-up failed: access_denied');
    expect(trackedActions()).toEqual(['failed']);
  });

  it('says the workspace exists when signing in to it fails', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    onboardingApi(accountCreated('acme'));
    mockAuthenticate.mockImplementation(async ({ mode }) => {
      if (mode === 'signup') return SIGNUP_AUTH;
      throw new Error('login_required');
    });

    // Act
    await run(['signup', ...workspaceFlags()]);

    // Assert
    expect(output.stderr).toContain('Workspace acme was created. Run `confidence login`');
    expect(output.stderr).toContain('Sign-up failed: login_required');
  });

  it('refuses to replace saved credentials unless --force is set', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['signup', ...workspaceFlags()]);

    expect(output.stderr).toContain('Use --force to replace these credentials');
    expect(mockAuthenticate).not.toHaveBeenCalled();
  });

  it('replaces saved credentials with --force', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    onboardingApi(accountCreated('acme'));
    browserSucceeds();

    await run(['signup', ...workspaceFlags(), '--force']);

    expect(trackedActions()).toEqual(['completed']);
  });

  it('warns that CONFIDENCE_TOKEN still overrides the new credentials', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    stubEnv('CONFIDENCE_TOKEN', 'env-token');
    onboardingApi(accountCreated('acme'));
    browserSucceeds();

    await run(['signup', ...workspaceFlags()]);

    expect(output.stderr).toContain('CONFIDENCE_TOKEN is set and overrides saved credentials');
  });

  it('prints the planned action in dry-run mode without authenticating', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['signup', ...workspaceFlags(), '--dry-run']);

    expect(output.stdout).toContain('"action": "signup"');
    expect(output.stdout).toContain('"displayName": "Acme"');
    expect(mockAuthenticate).not.toHaveBeenCalled();
    expect(trackedActions()).toEqual([]);
  });

  it('reports an invalid profile name instead of throwing', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['signup', ...workspaceFlags(), '--profile', 'Not Valid']);

    expect(output.stderr).toContain('Only lowercase letters');
    expect(process.exitCode).toBe(1);
  });
});

describe('signup in a terminal', () => {
  it('asks for the workspace name and region', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(true);
    using _output = captureOutput();
    const capture = onboardingApi(accountCreated('acme'));
    browserSucceeds();
    answerPrompts({ 'Workspace name': 'Acme', 'Where should your data be stored': 'US' });

    // Act
    await run(['signup']);

    // Assert
    expect(capture.requests[0]).toEqual({
      account: expect.objectContaining({ displayName: 'Acme', region: 'REGION_US' }),
    });
    expect(trackedActions()).toEqual(['completed']);
  });

  it('only accepts valid workspace names', async () => {
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(true);
    using _output = captureOutput();
    onboardingApi(accountCreated('acme'));
    browserSucceeds();
    answerPrompts({ 'Workspace name': 'Acme', 'Where should your data be stored': 'EU' });

    await run(['signup']);

    const { validate } = mockInput.mock.calls.find(([c]) =>
      c.message.includes('Workspace name'),
    )![0];
    expect(validate!('1 Bad')).toContain('3-21 characters');
    expect(validate!('Acme')).toBe(true);
  });

  it('waits for email verification before creating the workspace', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    const capture = onboardingApi(accountCreated('acme'));
    server.use(userinfoResponse('jane@acme.com', false));
    browserSucceeds();
    mockConfirm.mockImplementation(async () => {
      server.use(userinfoResponse('jane@acme.com', true));
      return true;
    });

    // Act
    await run(['signup', ...workspaceFlags()]);

    // Assert
    expect(output.stdout).toContain('Your email address is not verified yet');
    expect(capture.requests).toHaveLength(1);
    expect(trackedActions()).toEqual(['completed']);
  });

  it('cancels when the user has not verified their email', async () => {
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    const capture = onboardingApi(accountCreated('acme'));
    server.use(userinfoResponse('jane@acme.com', false));
    browserSucceeds();
    answerPrompts({ 'verified your email': false });

    await run(['signup', ...workspaceFlags()]);

    expect(output.stdout).toContain('Sign-up cancelled.');
    expect(capture.requests).toHaveLength(0);
    expect(trackedActions()).toEqual(['aborted']);
  });

  it('asks before replacing saved credentials and stops when declined', async () => {
    using _auth = prepareAuthTokens('valid');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    answerPrompts({ 'replace these credentials': false });

    await run(['signup']);

    expect(output.stdout).toContain('Sign-up cancelled.');
    expect(mockAuthenticate).not.toHaveBeenCalled();
    expect(trackedActions()).toEqual(['aborted']);
  });

  it('still asks when the saved token is malformed', async () => {
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(true);
    using _output = captureOutput();
    writeFileSync(join(getConfigDir(), 'credentials.json'), JSON.stringify({ accessToken: 'x' }));
    answerPrompts({ 'replace these credentials': false });

    await run(['signup']);

    expect(mockConfirm).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('an existing account') }),
    );
  });

  it('treats Ctrl+C in a prompt as cancelling', async () => {
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    onboardingApi(accountCreated('acme'));
    browserSucceeds();
    mockInput.mockRejectedValue(
      Object.assign(new Error('User force closed'), { name: 'ExitPromptError' }),
    );

    await run(['signup']);

    expect(output.stdout).toContain('Sign-up cancelled.');
    expect(trackedActions()).toEqual(['aborted']);
    expect(process.exitCode).toBe(130);
  });

  it('treats Ctrl+C during the browser wait as cancelling', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    onboardingApi(accountCreated('acme'));
    const sigintListeners = process.listenerCount('SIGINT');
    mockAuthenticate.mockImplementation(
      ({ signal }) =>
        new Promise((_, reject) => {
          signal?.addEventListener('abort', () => reject(new AuthCancelledError()));
          queueMicrotask(() => process.emit('SIGINT'));
        }),
    );

    // Act
    await run(['signup', ...workspaceFlags()]);

    // Assert
    expect(trackedActions()).toEqual(['aborted']);
    expect(output.stdout).toContain('Sign-up cancelled.');
    expect(process.exitCode).toBe(130);
    expect(process.listenerCount('SIGINT')).toBe(sigintListeners);
  });

  it('treats Ctrl+C while creating the workspace as cancelling', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    server.use(
      userinfoResponse('jane@acme.com'),
      http.post(`${ONBOARDING_BASE_URL}${ONBOARDING_ACCOUNTS_PATH}`, () => {
        process.emit('SIGINT');
        return new Promise<never>(() => {});
      }),
    );
    browserSucceeds();

    // Act
    await run(['signup', ...workspaceFlags()]);

    // Assert
    expect(output.stdout).toContain('Sign-up cancelled.');
    expect(process.exitCode).toBe(130);
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
  });
});
