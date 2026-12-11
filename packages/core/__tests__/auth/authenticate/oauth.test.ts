import { http, passthrough } from 'msw';
import { server, tokenError, tokenResponse } from '@spotify-confidence/testing';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { AUTH_CALLBACK_PORT, type AuthMode, JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import { authenticate, startAuthentication } from '@auth/authenticate/index.js';
import { readCredentials } from '@auth/credentials/index.js';

// Never launch a real browser from tests.
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return { ...actual, execFile: vi.fn() };
});

const CALLBACK_URL = `http://localhost:${AUTH_CALLBACK_PORT}/callback`;

beforeEach(() => {
  server.use(http.get(CALLBACK_URL, () => passthrough()));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function useTokenHandler(claims: Record<string, unknown>) {
  server.use(tokenResponse(buildTestJwt(claims)));
}

/** Starts a login and collects every authorize URL it shows, in order. */
function startAuth(opts: Parameters<typeof authenticate>[0]) {
  const urls: string[] = [];
  const result = authenticate({ ...opts, onUrl: (url) => urls.push(url) });
  return {
    result,
    url: (index = 0) =>
      vi.waitFor(() => {
        expect(urls.length).toBeGreaterThan(index);
        return urls[index]!;
      }),
  };
}

async function hitCallback(query: string, init?: RequestInit): Promise<Response> {
  return vi.waitFor(() => fetch(`${CALLBACK_URL}${query}`, init));
}

async function completeAuth(mode: AuthMode): Promise<string> {
  const auth = startAuth({ mode });
  const authUrl = await auth.url();
  await hitCallback('?code=test-code');
  await auth.result;
  return authUrl;
}

describe('authenticate', () => {
  describe('when no workspace is remembered', () => {
    it('opens the authorize URL without an organization parameter', async () => {
      using _auth = prepareAuthTokens('none');
      useTokenHandler({ org_id: 'org_123' });
      const sut = completeAuth;

      const authUrl = await sut('login');

      expect(authUrl).not.toContain('organization=');
    });
  });

  describe('when a previous login succeeded', () => {
    it('remembers the org_id claim and passes it as organization on the next login', async () => {
      using _auth = prepareAuthTokens('none');
      useTokenHandler({ org_id: 'org_123' });
      const sut = completeAuth;

      await sut('login');
      const authUrl = await sut('login');

      expect(authUrl).toContain('organization=org_123');
    });

    it('falls back to the org_login_id claim when org_id is absent', async () => {
      using _auth = prepareAuthTokens('none');
      useTokenHandler({ [JWT_CLAIMS.organization]: 'acme' });
      const sut = completeAuth;

      await sut('login');
      const authUrl = await sut('login');

      expect(authUrl).toContain('organization=acme');
    });

    it('prefers the CONFIDENCE_ORGANIZATION env var over the remembered workspace', async () => {
      using _auth = prepareAuthTokens('none');
      useTokenHandler({ org_id: 'org_remembered' });
      const sut = completeAuth;

      await sut('login');
      vi.stubEnv('CONFIDENCE_ORGANIZATION', 'org_override');
      const authUrl = await sut('login');

      expect(authUrl).toContain('organization=org_override');
    });

    it('never passes an organization in signup mode', async () => {
      using _auth = prepareAuthTokens('none');
      useTokenHandler({ org_id: 'org_123' });
      const sut = completeAuth;

      await sut('login');
      const authUrl = await sut('signup');

      expect(authUrl).not.toContain('organization=');
    });
  });

  describe('when Auth0 rejects a login with a remembered workspace', () => {
    it('retries without the organization parameter instead of failing', async () => {
      // Arrange
      using _auth = prepareAuthTokens('none');
      useTokenHandler({ org_id: 'org_123' });
      const sut = completeAuth;
      await sut('login');

      // Act
      const auth = startAuth({ mode: 'login' });
      const authUrl = await auth.url();
      const response = await hitCallback('?error=invalid_request', { redirect: 'manual' });
      const retryUrl = response.headers.get('location')!;
      await hitCallback('?code=test-code');
      await auth.result;

      // Assert
      expect(authUrl).toContain('organization=org_123');
      expect(response.status).toBe(302);
      expect(retryUrl).toContain('/authorize?');
      expect(retryUrl).not.toContain('organization=');
    });
  });
});

describe('which client a login uses', () => {
  it('signs in with the CONFIDENCE_AUTH_CLIENT_ID client and refreshes with it later', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    useTokenHandler({ org_id: 'org_123' });
    vi.stubEnv('CONFIDENCE_AUTH_CLIENT_ID', 'new-cli-client');

    // Act
    const authUrl = await completeAuth('login');

    // Assert
    expect(new URL(authUrl).searchParams.get('client_id')).toBe('new-cli-client');
    expect(readCredentials()?.clientId).toBe('new-cli-client');
  });
});

describe('signup', () => {
  it('opens the sign-up form instead of the login form', async () => {
    using _auth = prepareAuthTokens('none');
    useTokenHandler({});

    const authUrl = new URL(await completeAuth('signup'));

    expect(authUrl.searchParams.get('screen_hint')).toBe('signup');
    expect(authUrl.searchParams.get('prompt')).toBe('login');
  });

  it('does not save the org-less signup token', async () => {
    using _auth = prepareAuthTokens('none');
    useTokenHandler({});

    await completeAuth('signup');

    expect(readCredentials()).toBeNull();
  });
});

describe('login into a given workspace', () => {
  it('passes the requested organization and saves the token', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    useTokenHandler({ org_id: 'org_new' });

    // Act
    const auth = startAuth({ mode: 'login', organization: 'new-workspace' });
    const authUrl = new URL(await auth.url());
    await hitCallback('?code=test-code');
    await auth.result;

    // Assert
    expect(authUrl.searchParams.get('organization')).toBe('new-workspace');
    expect(authUrl.searchParams.has('screen_hint')).toBe(false);
    expect(readCredentials()?.organization).toBe('org_new');
  });
});

describe('when the browser cannot reach the callback', () => {
  const BARE_CODE = 'Xy7_aB3-kLm9Qr2sT';
  function startPasteAuth(opts: Parameters<typeof startAuthentication>[0]) {
    const urls: string[] = [];
    const session = startAuthentication({ ...opts, onUrl: (url) => urls.push(url) });
    const url = (index = 0) =>
      vi.waitFor(() => {
        expect(urls.length).toBeGreaterThan(index);
        return urls[index]!;
      });
    return { ...session, url };
  }

  it('completes the login with a pasted callback address and saves the token', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    useTokenHandler({ org_id: 'org_pasted' });
    const sut = startPasteAuth({ mode: 'login' });
    await sut.url();

    // Act
    const pasted = await sut.paste(`localhost:${AUTH_CALLBACK_PORT}/callback?code=test-code`);
    await sut.result;

    // Assert
    expect(pasted).toEqual({ accepted: true });
    expect(readCredentials()?.organization).toBe('org_pasted');
  });

  it('rejects a paste that is not the callback and keeps waiting', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    useTokenHandler({ org_id: 'org_123' });
    const sut = startPasteAuth({ mode: 'login' });
    await sut.url();

    // Act
    const pasted = await sut.paste('https://app.confidence.spotify.com/');
    await sut.paste(BARE_CODE);

    // Assert
    expect(pasted).toMatchObject({ accepted: false, reason: expect.stringContaining('callback') });
    await expect(sut.result).resolves.toMatchObject({ accessToken: expect.any(String) });
  });

  it('shows a new sign-in URL without the remembered workspace when the pasted callback is an error', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    useTokenHandler({ org_id: 'org_123' });
    await completeAuth('login');
    const sut = startPasteAuth({ mode: 'login' });
    await sut.url();

    // Act
    await sut.paste(`http://localhost:${AUTH_CALLBACK_PORT}/callback?error=invalid_request`);
    const retryUrl = await sut.url(1);
    await sut.paste(BARE_CODE);
    await sut.result;

    // Assert
    expect(retryUrl).toContain('/authorize?');
    expect(retryUrl).not.toContain('organization=');
  });

  it('still accepts the local callback while a paste is possible', async () => {
    using _auth = prepareAuthTokens('none');
    useTokenHandler({ org_id: 'org_123' });
    const sut = startPasteAuth({ mode: 'login' });
    await sut.url();

    await hitCallback('?code=test-code');

    await expect(sut.result).resolves.toMatchObject({ accessToken: expect.any(String) });
  });

  it('lets the user paste again when the sign-in service refuses the code', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    server.use(tokenError(403));
    const sut = startPasteAuth({ mode: 'login' });
    await sut.url();

    // Act
    const pasted = await sut.paste(BARE_CODE);
    useTokenHandler({ org_id: 'org_123' });
    await sut.paste(BARE_CODE);

    // Assert
    expect(pasted).toMatchObject({
      accepted: false,
      reason: expect.stringContaining('not accepted'),
    });
    await expect(sut.result).resolves.toMatchObject({ accessToken: expect.any(String) });
  });

  it('ignores a paste after the login finished, keeping the saved session', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    useTokenHandler({ org_id: 'org_first' });
    const sut = startPasteAuth({ mode: 'login' });
    await sut.url();
    await hitCallback('?code=test-code');
    await sut.result;

    // Act
    useTokenHandler({ org_id: 'org_second' });
    await sut.paste(BARE_CODE);

    // Assert
    expect(readCredentials()?.organization).toBe('org_first');
  });
});
