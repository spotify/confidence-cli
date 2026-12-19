import { describe, it, expect } from 'bun:test';
import {
  accountCreated,
  accountRefused,
  captureAccountCreation,
  countryCheck,
  server,
} from '@spotify-confidence/testing';
import {
  createWorkspace,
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

describe('createWorkspace', () => {
  it('sends the account details in the onboarding API format', async () => {
    // Arrange
    const capture = captureAccountCreation(accountCreated('acme-xyz'));
    server.use(capture.handler);

    // Act
    const sut = await createWorkspace('token', { ...ACCOUNT, adminEmail: 'jane@acme.com' });

    // Assert
    expect(sut).toMatchObject({ loginId: 'acme-xyz' });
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
    [accountRefused('ACCOUNT_ALREADY_EXISTS', 'You already have an account'), 'already have'],
    [accountRefused('ACCOUNT_UNDER_REVIEW', 'Under review'), 'under review'],
    [{ status: 400, body: { message: 'Please use a work email' } }, 'requires a work email'],
    [
      { status: 400, body: { code: 9, message: 'Signup is not enabled' } },
      'rejected: Signup is not enabled',
    ],
    [{ status: 401, body: { message: 'Unauthorized' } }, 'session expired'],
    [{ status: 503, body: { message: 'Unavailable' } }, 'not responding (Unavailable)'],
  ] as const)('explains %j with %s', async (response, explanation) => {
    server.use(captureAccountCreation(response).handler);

    const sut = createWorkspace('token', ACCOUNT);

    await expect(sut).rejects.toThrow(explanation);
  });

  it('posts only once', async () => {
    const capture = captureAccountCreation({ status: 504, body: { message: 'deadline exceeded' } });
    server.use(capture.handler);

    const sut = createWorkspace('token', ACCOUNT);

    await expect(sut).rejects.toThrow('not responding');
    expect(capture.requests).toHaveLength(1);
  });

  it('stops when the signal aborts', async () => {
    server.use(captureAccountCreation(accountCreated('acme')).handler);
    const controller = new AbortController();
    controller.abort();

    await expect(createWorkspace('token', ACCOUNT, controller.signal)).rejects.toThrow();
  });
});
