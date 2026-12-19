import { describe, it, expect, mock, beforeEach, afterEach } from 'bun:test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  accountCreated,
  accountRefused,
  approveDeviceLogin,
  AUTH_URL,
  captureAccountCreation,
  countryCheck,
  denyDeviceLogin,
  http,
  HttpResponse,
  server,
  userinfoResponse,
} from '@spotify-confidence/testing';
import {
  buildTestJwt,
  deviceAuthorization,
  prepareAuthTokens,
} from '@spotify-confidence/testing/auth';
import {
  JWT_CLAIMS,
  ONBOARDING_ACCOUNTS_PATH,
  ONBOARDING_BASE_URL,
} from '@spotify-confidence/shared-kernel';
import { stubEnv } from '@spotify-confidence/testing/mocks';

type PromptConfig = { message: string; default?: string; validate?: (v: string) => unknown };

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
    getTelemetry: () => ({ track: mockTrack, updateRegion: mock(), flush: mock() }),
  };
});

const { getConfigDir, readCredentials } = await import('@spotify-confidence/core');
const { captureOutput } = await import('../helpers/capture.js');
const { runCli: run } = await import('../helpers/run-command.js');
const { simulateTTY } = await import('../helpers/simulate-tty.js');

function workspaceFlags(overrides: Record<string, string> = {}): string[] {
  const values = { 'display-name': 'Acme', region: 'EU' };
  return Object.entries({ ...values, ...overrides }).flatMap(([flag, value]) => [
    `--${flag}`,
    value,
  ]);
}

function approveIdentity(token = buildTestJwt()) {
  approveDeviceLogin(token, {
    once: true,
    grant: { device_code: 'identity', user_code: 'IDENTITY-CODE' },
  });
}

beforeEach(() => {
  approveDeviceLogin();
});

function onboardingApi(...responses: Parameters<typeof captureAccountCreation>) {
  approveIdentity();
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
  mockConfirm.mockReset();
  mockInput.mockReset();
  mockSelect.mockReset();
  mockTrack.mockReset();
  process.exitCode = undefined;
});

describe('signup without a terminal', () => {
  it('reports the created workspace separately from the browser selection', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    approveDeviceLogin(
      buildTestJwt({ [JWT_CLAIMS.accountName]: 'accounts/acme-x1', [JWT_CLAIMS.region]: 'US' }),
    );
    const capture = onboardingApi(accountCreated('acme-x1'));

    // Act
    await run(['signup', ...workspaceFlags(), '--admin-email', 'ops@acme.com', '--output=plain']);

    // Assert
    expect(capture.requests).toEqual([
      {
        account: {
          displayName: 'Acme',
          region: 'REGION_EU',
          adminEmail: 'ops@acme.com',
          companyWebsite: 'acme.com',
          authConnections: [{ googleAuthConnection: {} }, { passwordAuthConnection: {} }],
        },
      },
    ]);
    expect(output.stdout).toContain('Created workspace Acme (acme-x1).');
    expect(output.stdout).toContain('(US)');
    expect(output.stdout).not.toContain('jane@acme.com');
    expect(trackedActions()).toEqual(['completed']);
  });

  it.each([
    ['uses --website instead of the email domain', ['--website', 'acme.io'], 'acme.io'],
    ['sends no website for a free email address', [], undefined],
  ])('%s', async (_name, extra, website) => {
    using _auth = prepareAuthTokens('none');
    using _output = captureOutput();
    approveIdentity();
    const capture = captureAccountCreation(accountCreated('acme'));
    server.use(
      userinfoResponse(website === undefined ? 'jane@gmail.com' : 'jane@acme.com'),
      capture.handler,
    );

    await run(['signup', ...workspaceFlags(), ...extra]);

    expect(
      (capture.requests[0] as { account: { companyWebsite?: string } }).account.companyWebsite,
    ).toBe(website);
  });

  it('prints one JSON result and saves only the selected profile after both approvals', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    const previous = readCredentials();
    onboardingApi(accountCreated('acme'));

    // Act
    await run(['signup', ...workspaceFlags(), '--profile', 'staging', '--json']);

    // Assert
    expect(JSON.parse(output.stdout)).toEqual({
      data: {
        createdWorkspace: { displayName: 'Acme', loginId: 'acme' },
        workspace: 'accounts/acme',
        region: 'EU',
      },
    });
    expect(output.stderr).toContain('Code: IDENTITY-CODE');
    expect(output.stderr).toContain('Code: TEST-CODE');
    expect(output.stderr).not.toContain(deviceAuthorization().device_code);
    expect(readCredentials('staging')?.accessToken).toBeTruthy();
    expect(readCredentials()).toEqual(previous);
  });

  it('lists the missing flags before opening the browser', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['signup']);

    expect(output.stderr).toContain('--display-name is required without a terminal');
    expect(output.stderr).toContain('--region is required without a terminal');
    expect(output.stderr).not.toContain('Open this link');
  });

  it('rejects an invalid workspace name before opening the browser', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['signup', ...workspaceFlags({ 'display-name': '1 Bad' })]);

    expect(output.stderr).toContain('--display-name: 3-21 characters');
    expect(output.stderr).not.toContain('Open this link');
  });

  it('stops before the browser when sign-up is not available in the country', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    server.use(countryCheck(false));

    await run(['signup', ...workspaceFlags()]);

    expect(output.stderr).toContain("isn't available in your country");
    expect(output.stderr).not.toContain('Open this link');
  });

  it('stops when the email is not verified', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    const capture = onboardingApi(accountCreated('acme'));
    server.use(userinfoResponse('jane@acme.com', false));

    await run(['signup', ...workspaceFlags(), '--profile=work']);

    expect(output.stderr).toContain('Your email address is not verified yet');
    expect(output.stderr).toContain('confidence signup --profile=work');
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

    await run(['signup', ...workspaceFlags()]);

    expect(output.stderr).toContain(text);
    expect(readCredentials()).toBeNull();
    expect(trackedActions()).toEqual(['failed']);
    expect(process.exitCode).toBe(1);
  });

  it('reports a browser flow error', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    onboardingApi(accountCreated('acme'));
    denyDeviceLogin();

    await run(['signup', ...workspaceFlags()]);

    expect(output.stderr).toContain('Sign-up failed: Sign-in was denied');
    expect(trackedActions()).toEqual(['failed']);
  });

  it('says the workspace exists when signing in to it fails', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    denyDeviceLogin();
    onboardingApi(accountCreated('acme'));

    // Act
    await run(['signup', ...workspaceFlags(), '--profile=work']);

    // Assert
    expect(output.stderr).toContain(
      'Workspace Acme (acme) was created. Run `confidence login --profile=work`',
    );
    expect(output.stderr).toContain('Signing in failed: Sign-in was denied');
    expect(readCredentials('work')).toBeNull();
    expect(trackedActions()).toEqual(['completed']);
    expect(process.exitCode).toBe(1);
  });

  it('prints the created workspace as JSON when signing in to it fails', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    denyDeviceLogin();
    onboardingApi(accountCreated('acme'));

    // Act
    await run(['signup', ...workspaceFlags(), '--profile=work', '--json']);

    // Assert
    expect(JSON.parse(output.stdout).data).toEqual({
      createdWorkspace: { displayName: 'Acme', loginId: 'acme' },
      workspace: null,
      nextCommand: 'confidence login --profile=work',
    });
  });

  it('refuses a browser sign-in to a different workspace', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    approveDeviceLogin(buildTestJwt({ [JWT_CLAIMS.accountName]: 'accounts/other' }));
    onboardingApi(accountCreated('acme'));

    // Act
    await run(['signup', ...workspaceFlags()]);

    // Assert
    expect(output.stderr).toContain('You signed in to accounts/other, not Acme.');
    expect(output.stderr).toContain('Workspace Acme (acme) was created.');
    expect(readCredentials()).toBeNull();
    expect(process.exitCode).toBe(1);
  });

  it.each([
    ['--website', 'not a site'],
    ['--admin-email', 'ops'],
  ])('rejects an invalid %s before any sign-in', async (flag, value) => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['signup', ...workspaceFlags(), flag, value]);

    expect(output.stderr).toContain(`${flag}:`);
    expect(output.stderr).not.toContain('Open this link');
  });

  it('refuses to replace saved credentials unless --force is set', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['signup', ...workspaceFlags()]);

    expect(output.stderr).toContain('Use --force to replace these credentials');
    expect(output.stderr).not.toContain('Open this link');
  });

  it('replaces saved credentials with --force', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    const previous = readCredentials();
    onboardingApi(accountCreated('acme'));

    await run(['signup', ...workspaceFlags(), '--force']);

    expect(readCredentials()?.accessToken).toBeTruthy();
    expect(readCredentials()).not.toEqual(previous);
  });

  it('warns that CONFIDENCE_TOKEN still overrides the new credentials', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    stubEnv('CONFIDENCE_TOKEN', 'env-token');
    onboardingApi(accountCreated('acme'));

    await run(['signup', ...workspaceFlags()]);

    expect(output.stderr).toContain('CONFIDENCE_TOKEN is set and overrides saved credentials');
  });

  it('prints the planned action in dry-run mode without authenticating', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['signup', ...workspaceFlags(), '--dry-run']);

    expect(output.stdout).toContain('"action": "signup"');
    expect(output.stdout).toContain('"displayName": "Acme"');
    expect(output.stderr).not.toContain('Open this link');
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
  it.each([
    [true, 'signs in to it'],
    [false, 'stops when declined'],
  ])('offers the workspace the browser sign-in picked and %s', async (accept) => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    approveIdentity(buildTestJwt({ [JWT_CLAIMS.accountName]: 'accounts/opal-palm' }));
    const capture = captureAccountCreation(accountCreated('acme'));
    server.use(userinfoResponse('jane@acme.com'), capture.handler);
    answerPrompts({ "You're already in accounts/opal-palm": accept });

    // Act
    await run(['signup', '--profile=work']);

    // Assert
    expect(capture.requests).toHaveLength(0);
    if (accept) {
      expect(output.stdout).toContain('Authenticated as accounts/opal-palm');
      expect(readCredentials('work')?.accessToken).toBeTruthy();
    } else {
      expect(output.stderr).toContain('You already have a Confidence account');
      expect(readCredentials('work')).toBeNull();
      expect(process.exitCode).toBe(1);
    }
  });

  it('asks for the workspace name and region', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(true);
    using _output = captureOutput();
    const capture = onboardingApi(accountCreated('acme'));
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
    mockConfirm.mockImplementation(async () => {
      server.use(userinfoResponse('jane@acme.com', true));
      return true;
    });

    // Act
    await run(['signup', ...workspaceFlags()]);

    // Assert
    expect(output.stderr).toContain('Your email address is not verified yet');
    expect(capture.requests).toHaveLength(1);
    expect(trackedActions()).toEqual(['completed']);
  });

  it('cancels when the user has not verified their email', async () => {
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    const capture = onboardingApi(accountCreated('acme'));
    server.use(userinfoResponse('jane@acme.com', false));
    answerPrompts({ 'verified your email': false });

    await run(['signup', ...workspaceFlags()]);

    expect(output.stderr).toContain('Sign-up cancelled.');
    expect(capture.requests).toHaveLength(0);
    expect(trackedActions()).toEqual(['aborted']);
  });

  it('asks before replacing saved credentials and stops when declined', async () => {
    using _auth = prepareAuthTokens('valid');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    answerPrompts({ 'replace these credentials': false });

    await run(['signup']);

    expect(output.stderr).toContain('Sign-up cancelled.');
    expect(output.stderr).not.toContain('Open this link');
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
    mockInput.mockRejectedValue(
      Object.assign(new Error('User force closed'), { name: 'ExitPromptError' }),
    );

    await run(['signup']);

    expect(output.stderr).toContain('Sign-up cancelled.');
    expect(trackedActions()).toEqual(['aborted']);
    expect(process.exitCode).toBe(130);
  });

  it('treats Ctrl+C during the browser wait as cancelling', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    onboardingApi(accountCreated('acme'));
    const sigintListeners = process.listenerCount('SIGINT');
    server.use(
      http.post(AUTH_URL, () => {
        process.emit('SIGINT');
        return HttpResponse.json({ error: 'authorization_pending' }, { status: 400 });
      }),
    );

    // Act
    await run(['signup', ...workspaceFlags()]);

    // Assert
    expect(trackedActions()).toEqual(['aborted']);
    expect(output.stderr).toContain('Sign-up cancelled.');
    expect(process.exitCode).toBe(130);
    expect(process.listenerCount('SIGINT')).toBe(sigintListeners);
  });

  it('treats Ctrl+C while creating the workspace as cancelling', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    approveIdentity();
    server.use(
      userinfoResponse('jane@acme.com'),
      http.post(`${ONBOARDING_BASE_URL}${ONBOARDING_ACCOUNTS_PATH}`, () => {
        process.emit('SIGINT');
        return new Promise<never>(() => {});
      }),
    );

    // Act
    await run(['signup', ...workspaceFlags()]);

    // Assert
    expect(output.stderr).toContain('Sign-up cancelled.');
    expect(process.exitCode).toBe(130);
    expect(readCredentials()).toBeNull();
  });
});
