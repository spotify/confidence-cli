import { server, tokenError, tokenResponse } from '@spotify-confidence/testing';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { beginLogin, finishLogin } from '@auth/authenticate/index.js';
import { readCredentials } from '@auth/credentials/index.js';

const CALLBACK = 'http://localhost:8084/callback?code=test-code-from-browser&state=x';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('two-step login', () => {
  it('returns an authorize URL with a PKCE challenge', () => {
    using _auth = prepareAuthTokens('none');

    const sut = beginLogin();

    expect(sut).toContain('/authorize?');
    expect(sut).toContain('code_challenge=');
  });

  it('finishes from the pasted callback address and stores the tokens', async () => {
    using _auth = prepareAuthTokens('none');
    server.use(tokenResponse(buildTestJwt({ org_id: 'org_123' })));
    beginLogin();

    await finishLogin({ input: CALLBACK });

    expect(readCredentials()?.organization).toBe('org_123');
  });

  it('refuses to finish when no login was started', async () => {
    using _auth = prepareAuthTokens('none');

    await expect(finishLogin({ input: CALLBACK })).rejects.toThrow(/No sign-in is waiting/);
  });

  it('refuses to finish a login started more than 10 minutes ago', async () => {
    using _auth = prepareAuthTokens('none');
    beginLogin();
    vi.useFakeTimers({ now: Date.now() + 11 * 60_000, toFake: ['Date'] });

    await expect(finishLogin({ input: CALLBACK })).rejects.toThrow(/No sign-in is waiting/);
  });

  it('rejects an address that is not the callback, such as the app home', async () => {
    using _auth = prepareAuthTokens('none');
    beginLogin();

    const sut = finishLogin({ input: 'https://app.confidence.spotify.com/?iss=x' });

    await expect(sut).rejects.toThrow(/not the sign-in callback/);
  });

  it('keeps the login waiting after a refused code, so a second paste can finish it', async () => {
    using _auth = prepareAuthTokens('none');
    beginLogin();
    server.use(tokenError(403, { error: 'invalid_grant' }));
    await expect(finishLogin({ input: CALLBACK })).rejects.toThrow(/not accepted/);
    server.use(tokenResponse(buildTestJwt({ org_id: 'org_123' })));

    await finishLogin({ input: CALLBACK });

    expect(readCredentials()?.organization).toBe('org_123');
  });

  it('can only be finished once', async () => {
    using _auth = prepareAuthTokens('none');
    server.use(tokenResponse(buildTestJwt({ org_id: 'org_123' })));
    beginLogin();
    await finishLogin({ input: CALLBACK });

    await expect(finishLogin({ input: CALLBACK })).rejects.toThrow(/No sign-in is waiting/);
  });

  it('finishes with the client it started with, and saves it with the tokens', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    server.use(tokenResponse(buildTestJwt({ org_id: 'org_123' })));
    vi.stubEnv('CONFIDENCE_AUTH_CLIENT_ID', 'client-at-start');
    beginLogin();
    vi.stubEnv('CONFIDENCE_AUTH_CLIENT_ID', 'client-changed-later');

    // Act
    await finishLogin({ input: CALLBACK });

    // Assert
    expect(readCredentials()?.clientId).toBe('client-at-start');
  });
});
