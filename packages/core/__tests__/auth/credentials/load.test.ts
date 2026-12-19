import { describe, it, expect } from 'bun:test';
import { writeFileSync } from 'node:fs';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { loadValidToken } from '@auth/credentials/load.js';
import { credentialsPath } from '@auth/credentials/paths.js';
import { stubEnv } from '@spotify-confidence/testing/mocks';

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
  it('treats a missing token as logged out', () => {
    using _auth = prepareAuthTokens('none');

    expect(loadValidToken()).toEqual({ token: null, expired: false });
  });

  it('treats an unreadable credentials file as logged out', () => {
    using _auth = prepareAuthTokens('valid');
    writeFileSync(credentialsPath(), '{ not json');

    expect(loadValidToken()).toEqual({ token: null, expired: false });
  });

  it('prefers the CONFIDENCE_TOKEN env var', () => {
    using _auth = prepareAuthTokens('valid');
    const envToken = buildTestJwt({ email: 'ci@example.com' });
    vi.stubEnv('CONFIDENCE_TOKEN', envToken);

    expect(loadValidToken().token).toBe(envToken);
  });
});
