import { describe, it, expect } from 'bun:test';
import { writeFileSync } from 'node:fs';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { loadPersistedToken, loadValidToken } from '@auth/credentials/load.js';
import { credentialsPath } from '@auth/credentials/paths.js';
import { stubEnv } from '@spotify-confidence/testing/mocks';

describe('loadPersistedToken', () => {
  it('returns the persisted token', () => {
    using _auth = prepareAuthTokens('valid');

    expect(loadPersistedToken()).not.toBeNull();
  });

  it('returns null when no token exists', () => {
    using _auth = prepareAuthTokens('none');

    expect(loadPersistedToken()).toBeNull();
  });

  it('returns null instead of throwing when the credentials file is malformed', () => {
    using _auth = prepareAuthTokens('valid');
    writeFileSync(credentialsPath(), '{ not json');

    expect(loadPersistedToken()).toBeNull();
  });

  it('returns CONFIDENCE_TOKEN env var when set', () => {
    using _auth = prepareAuthTokens('valid');
    const envToken = buildTestJwt({ email: 'ci@example.com' });
    stubEnv('CONFIDENCE_TOKEN', envToken);

    expect(loadPersistedToken()).toBe(envToken);
  });
});

describe('loadValidToken', () => {
  it('returns a still-valid token', () => {
    using _auth = prepareAuthTokens('valid');

    expect(loadValidToken().token).not.toBeNull();
  });

  it('reports an expired token without returning it', () => {
    using _auth = prepareAuthTokens('expired');

    expect(loadValidToken()).toEqual({ token: null, expired: true });
  });

  it('treats a malformed token as logged out', () => {
    using _auth = prepareAuthTokens('none');
    stubEnv('CONFIDENCE_TOKEN', 'not-a-jwt');

    expect(loadValidToken()).toEqual({ token: null, expired: false });
  });
});
