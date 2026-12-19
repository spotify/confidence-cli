import { describe, it, expect } from 'bun:test';
import {
  accountCreated,
  accountRefused,
  captureAccountCreation,
  countryCheck,
  server,
} from '@spotify-confidence/testing';
import {
  createAccount,
  isCountrySupported,
  isValidDisplayName,
  type NewAccount,
} from '@accounts/index.js';

const ACCOUNT: NewAccount = { displayName: 'Acme', region: 'EU' };

describe('isValidDisplayName', () => {
  it.each(['Acme', 'Acme Corp', 'acme-2', 'a'.repeat(21)])('accepts %s', (name) => {
    expect(isValidDisplayName(name)).toBe(true);
  });

  it.each(['ab', '1acme', 'acme-', 'acme ', 'Ünïcode Co', 'a'.repeat(22)])('rejects %s', (name) => {
    expect(isValidDisplayName(name)).toBe(false);
  });
});

describe('isCountrySupported', () => {
  it('reports whether sign-up is allowed', async () => {
    server.use(countryCheck(false));

    expect(await isCountrySupported()).toBe(false);
  });
});

describe('createAccount', () => {
  it('sends the account details in the onboarding API format', async () => {
    // Arrange
    const capture = captureAccountCreation(accountCreated('acme-xyz'));
    server.use(capture.handler);

    // Act
    const result = await createAccount('token', { ...ACCOUNT, adminEmail: 'jane@acme.com' });

    // Assert
    expect(result).toEqual({
      ok: true,
      account: expect.objectContaining({ loginId: 'acme-xyz' }),
    });
    expect(capture.requests).toEqual([
      {
        account: {
          displayName: 'Acme',
          region: 'REGION_EU',
          adminEmail: 'jane@acme.com',
          authConnections: [{ googleAuthConnection: {} }, { passwordAuthConnection: {} }],
        },
      },
    ]);
  });

  it.each([
    [
      accountRefused('ACCOUNT_ALREADY_EXISTS', 'You already have an account'),
      'already-has-account',
    ],
    [accountRefused('ACCOUNT_UNDER_REVIEW', 'Under review'), 'under-review'],
    [{ status: 400, body: { message: 'Please use a work email' } }, 'work-email-required'],
    [{ status: 400, body: { code: 9, message: 'Signup is not enabled' } }, 'invalid'],
    [{ status: 401, body: { message: 'Unauthorized' } }, 'unauthorized'],
    [{ status: 503, body: { message: 'Unavailable' } }, 'unavailable'],
  ] as const)('maps %j to %s', async (response, reason) => {
    server.use(captureAccountCreation(response).handler);

    const result = await createAccount('token', ACCOUNT);

    expect(result).toEqual({
      ok: false,
      reason,
      message: (response.body as { message: string }).message,
    });
  });

  it('posts only once', async () => {
    const capture = captureAccountCreation({ status: 504, body: { message: 'deadline exceeded' } });
    server.use(capture.handler);

    const result = await createAccount('token', ACCOUNT);

    expect(result).toEqual(expect.objectContaining({ ok: false, reason: 'unavailable' }));
    expect(capture.requests).toHaveLength(1);
  });

  it('stops when the signal aborts', async () => {
    server.use(captureAccountCreation(accountCreated('acme')).handler);
    const controller = new AbortController();
    controller.abort();

    await expect(createAccount('token', ACCOUNT, controller.signal)).rejects.toThrow();
  });
});
