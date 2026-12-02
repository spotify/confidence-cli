import {
  accountCreated,
  captureAccountCreation,
  loginIdAvailability,
  server,
} from '@spotify-confidence/testing';
import {
  createAccount,
  isLoginIdAvailable,
  isValidLoginId,
  suggestLoginIds,
  type NewAccount,
} from '@accounts/index.js';

const ACCOUNT: NewAccount = {
  loginId: 'acme',
  displayName: 'Acme',
  region: 'EU',
  loginMethod: 'both',
  adminEmail: 'jane@acme.com',
  allowedLoginEmailDomains: ['acme.com'],
};

afterEach(() => {
  vi.useRealTimers();
});

describe('isValidLoginId', () => {
  it.each(['acme', 'a1b', 'acme-corp', 'a'.repeat(21)])('accepts %s', (loginId) => {
    expect(isValidLoginId(loginId)).toBe(true);
  });

  it.each(['ab', 'Acme', '1acme', 'acme-', 'a'.repeat(22), 'acme_corp'])(
    'rejects %s',
    (loginId) => {
      expect(isValidLoginId(loginId)).toBe(false);
    },
  );
});

describe('suggestLoginIds', () => {
  it('derives names from the email, ignoring + suffixes', () => {
    expect(suggestLoginIds('jane+test@acme.com')).toEqual(['jane', 'jane-acme', 'acme-jane']);
  });

  it('only suggests valid names', () => {
    const sut = suggestLoginIds('J.Doe_99@my-company.co.uk');

    expect(sut.length).toBeGreaterThan(0);
    expect(sut.every(isValidLoginId)).toBe(true);
  });
});

describe('isLoginIdAvailable', () => {
  it('reports free and taken names', async () => {
    server.use(loginIdAvailability(['taken']));

    expect(await isLoginIdAvailable('free')).toBe(true);
    expect(await isLoginIdAvailable('taken')).toBe(false);
  });
});

describe('createAccount', () => {
  it('sends the account details in the onboarding API format', async () => {
    // Arrange
    const capture = captureAccountCreation(accountCreated('acme'));
    server.use(capture.handler);

    // Act
    const result = await createAccount('token', ACCOUNT);

    // Assert
    expect(result).toEqual({ ok: true, account: expect.objectContaining({ loginId: 'acme' }) });
    expect(capture.requests[0]).toEqual({
      account: {
        displayName: 'Acme',
        loginId: 'acme',
        region: 'REGION_EU',
        authConnections: [{ googleAuthConnection: {} }, { passwordAuthConnection: {} }],
        adminEmail: 'jane@acme.com',
        allowedLoginEmailDomains: ['acme.com'],
      },
    });
  });

  it.each([
    [400, { message: 'Please use a work email' }, 'work-email-required'],
    [400, { message: 'You already have an account' }, 'already-has-account'],
    [400, { code: 9, message: 'Please verify your email' }, 'email-not-verified'],
    [400, { code: 9, message: 'Account flagged' }, 'under-review'],
    [400, { message: 'displayName is too short' }, 'invalid'],
    [401, { message: 'Unauthorized' }, 'unauthorized'],
    [409, { message: 'Already exists' }, 'name-taken'],
  ] as const)('maps HTTP %i %j to %s', async (status, body, reason) => {
    server.use(captureAccountCreation({ status, body }).handler);

    const result = await createAccount('token', ACCOUNT);

    expect(result).toEqual({ ok: false, reason, message: body.message });
  });

  it('retries when the service times out', async () => {
    // Arrange
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const capture = captureAccountCreation(
      { status: 504, body: { message: 'deadline exceeded' } },
      accountCreated('acme'),
    );
    server.use(capture.handler);

    // Act
    const pending = createAccount('token', ACCOUNT);
    await vi.waitFor(() => expect(capture.requests).toHaveLength(1));
    await vi.advanceTimersByTimeAsync(3_000);
    const result = await pending;

    // Assert
    expect(result.ok).toBe(true);
    expect(capture.requests).toHaveLength(2);
  });

  it('treats a name conflict after a timed-out attempt as created', async () => {
    // Arrange
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const capture = captureAccountCreation(
      { status: 504, body: { message: 'deadline exceeded' } },
      { status: 409, body: { message: 'Already exists' } },
    );
    server.use(capture.handler);

    // Act
    const pending = createAccount('token', ACCOUNT);
    await vi.waitFor(() => expect(capture.requests).toHaveLength(1));
    await vi.advanceTimersByTimeAsync(3_000);
    const result = await pending;

    // Assert
    expect(result).toEqual({ ok: true, account: expect.objectContaining({ loginId: 'acme' }) });
  });

  it('stops when the signal aborts', async () => {
    server.use(captureAccountCreation(accountCreated('acme')).handler);
    const controller = new AbortController();
    controller.abort();

    await expect(createAccount('token', ACCOUNT, controller.signal)).rejects.toThrow();
  });
});
