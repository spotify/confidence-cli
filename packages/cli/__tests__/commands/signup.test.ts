import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  accountCreated,
  captureAccountCreation,
  http,
  loginIdAvailability,
  server,
  userinfoResponse,
} from '@spotify-confidence/testing';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { ONBOARDING_BASE_URL } from '@spotify-confidence/shared-kernel';
import { AuthCancelledError, getConfigDir, type AuthResult } from '@spotify-confidence/core';
import { captureOutput } from '../helpers/capture.js';
import { runCli as run } from '../helpers/run-command.js';
import { simulateTTY } from '../helpers/simulate-tty.js';

type AuthOpts = { mode: string; profile?: string; organization?: string; signal?: AbortSignal };
type PromptConfig = { message: string; default?: string; validate?: (v: string) => unknown };

const mockAuthenticate = vi.fn<(opts: AuthOpts) => Promise<AuthResult>>();
const mockConfirm = vi.fn<(config: PromptConfig) => Promise<boolean>>();
const mockInput = vi.fn<(config: PromptConfig) => Promise<string>>();
const mockSelect = vi.fn<(config: PromptConfig) => Promise<string>>();
const mockTrack = vi.fn();

vi.mock('@inquirer/confirm', () => ({ default: (c: PromptConfig) => mockConfirm(c) }));
vi.mock('@inquirer/input', () => ({ default: (c: PromptConfig) => mockInput(c) }));
vi.mock('@inquirer/select', () => ({ default: (c: PromptConfig) => mockSelect(c) }));
vi.mock('@spotify-confidence/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@spotify-confidence/core')>();
  return {
    ...actual,
    authenticate: (opts: AuthOpts) => mockAuthenticate(opts),
    getTelemetry: () => ({ track: mockTrack, updateRegion: vi.fn(), flush: vi.fn() }),
  };
});

const SIGNUP_AUTH: AuthResult = { accessToken: buildTestJwt({}), region: 'EU' };
const LOGIN_AUTH: AuthResult = {
  accessToken: buildTestJwt({ org_id: 'org_acme' }),
  region: 'EU',
  workspace: 'acme',
};

function workspaceFlags(overrides: Record<string, string> = {}): string[] {
  const values = {
    workspace: 'acme',
    'display-name': 'Acme',
    region: 'EU',
    'login-method': 'google',
  };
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
  server.use(loginIdAvailability(['taken']), userinfoResponse('jane@acme.com'), capture.handler);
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
  vi.unstubAllEnvs();
});

describe('signup without a terminal', () => {
  it('creates the workspace and signs in to it', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    const capture = onboardingApi(accountCreated('acme'));
    browserSucceeds();

    // Act
    await run(['signup', ...workspaceFlags(), '--allowed-domains', '@Acme.com']);

    // Assert
    expect(capture.requests).toEqual([
      {
        account: {
          displayName: 'Acme',
          loginId: 'acme',
          region: 'REGION_EU',
          authConnections: [{ googleAuthConnection: {} }],
          adminEmail: 'jane@acme.com',
          allowedLoginEmailDomains: ['acme.com'],
        },
      },
    ]);
    expect(output.stdout).toContain('Workspace Acme (acme) is ready.');
    expect(trackedActions()).toEqual(['completed']);
  });

  it('signs up first, then logs in to the new workspace with the chosen profile', async () => {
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

  it('lists the missing workspace flags before opening the browser', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['signup', '--workspace', 'acme']);

    expect(output.stderr).toContain('--display-name is required without a terminal');
    expect(output.stderr).toContain('--region is required without a terminal');
    expect(output.stderr).toContain('--login-method is required without a terminal');
    expect(mockAuthenticate).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
  });

  it('rejects an invalid workspace name before opening the browser', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['signup', ...workspaceFlags({ workspace: 'Not_Valid' })]);

    expect(output.stderr).toContain('--workspace: 3-21 characters');
    expect(mockAuthenticate).not.toHaveBeenCalled();
  });

  it('rejects a taken workspace name before opening the browser', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    onboardingApi(accountCreated('taken'));

    await run(['signup', ...workspaceFlags({ workspace: 'taken' })]);

    expect(output.stderr).toContain('The workspace name "taken" is taken');
    expect(mockAuthenticate).not.toHaveBeenCalled();
  });

  it('explains a rejected account and does not log in', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    onboardingApi({ status: 400, body: { message: 'Please use a work email' } });
    browserSucceeds();

    // Act
    await run(['signup', ...workspaceFlags()]);

    // Assert
    expect(output.stderr).toContain('Confidence requires a work email address');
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
    vi.stubEnv('CONFIDENCE_TOKEN', 'env-token');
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
    expect(output.stdout).toContain('"loginId": "acme"');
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
  it('asks for the workspace details, suggesting a name from the sign-up email', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    const capture = onboardingApi(accountCreated('jane'));
    browserSucceeds();
    answerPrompts({
      'Display name': 'Acme',
      'Where should your data be stored': 'US',
      'How should people log in': 'both',
      'Only allow logins': false,
    });

    // Act
    await run(['signup']);

    // Assert
    expect(capture.requests[0]).toEqual({
      account: expect.objectContaining({
        loginId: 'jane',
        region: 'REGION_US',
        adminEmail: 'jane@acme.com',
        allowedLoginEmailDomains: [],
      }),
    });
    expect(output.stdout).toContain('is ready.');
  });

  it('re-asks for the workspace name when it was taken meanwhile', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    const capture = onboardingApi(
      { status: 409, body: { message: 'Already exists' } },
      accountCreated('acme-2'),
    );
    browserSucceeds();
    answerPrompts({ 'Display name': 'Acme', 'Only allow logins': false });
    mockSelect.mockResolvedValueOnce('EU').mockResolvedValueOnce('google');
    mockInput
      .mockResolvedValueOnce('acme')
      .mockResolvedValueOnce('Acme')
      .mockResolvedValueOnce('jane@acme.com')
      .mockResolvedValueOnce('acme-2');

    // Act
    await run(['signup']);

    // Assert
    expect(output.stderr).toContain('That workspace name was just taken.');
    expect(
      capture.requests.map((r) => (r as { account: { loginId: string } }).account.loginId),
    ).toEqual(['acme', 'acme-2']);
    expect(mockAuthenticate).toHaveBeenLastCalledWith(
      expect.objectContaining({ mode: 'login', organization: 'acme-2' }),
    );
  });

  it('asks for another name when the --workspace name is taken', async () => {
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    const capture = onboardingApi(accountCreated('acme'));
    browserSucceeds();
    answerPrompts({
      'Workspace name': 'acme',
      'Display name': 'Acme',
      'Only allow logins': false,
    });

    await run(['signup', '--workspace', 'taken']);

    expect(output.stderr).toContain('The workspace name "taken" is taken.');
    expect(
      capture.requests.map((r) => (r as { account: { loginId: string } }).account.loginId),
    ).toEqual(['acme']);
  });

  it('only accepts valid, free workspace names', async () => {
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(true);
    using _output = captureOutput();
    onboardingApi(accountCreated('jane'));
    browserSucceeds();
    answerPrompts({ 'Display name': 'Acme', 'Only allow logins': false });

    await run(['signup']);
    const { validate } = mockInput.mock.calls.find(([c]) =>
      c.message.includes('Workspace name'),
    )![0];

    expect(await validate!('Bad_Name')).toContain('3-21 characters');
    expect(await validate!('taken')).toBe('"taken" is taken. Try another name.');
    expect(await validate!('free-name')).toBe(true);
  });

  it('waits for email verification, then retries', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    const capture = onboardingApi(
      { status: 400, body: { code: 9, message: 'Please verify your email' } },
      accountCreated('acme'),
    );
    browserSucceeds();
    answerPrompts({
      'Display name': 'Acme',
      'Only allow logins': false,
      'verified your email': true,
    });

    // Act
    await run(['signup', '--workspace', 'acme']);

    // Assert
    expect(output.stdout).toContain('Your email address is not verified yet');
    expect(capture.requests).toHaveLength(2);
    expect(trackedActions()).toEqual(['completed']);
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
      loginIdAvailability(),
      userinfoResponse('jane@acme.com'),
      http.post(`${ONBOARDING_BASE_URL}/v1/accounts`, () => {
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
