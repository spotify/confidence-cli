import { execFile } from 'node:child_process';
import { http, passthrough } from 'msw';
import { server, tokenResponse } from '@spotify-confidence/testing';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { AUTH_CALLBACK_PORT, type AuthMode, JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import { authenticate } from '@auth/authenticate/index.js';
import { readCredentials } from '@auth/credentials/index.js';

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

async function waitForOpenedUrl(): Promise<string> {
  const openedBrowsers = vi.mocked(execFile).mock.calls.length;
  await vi.waitFor(() =>
    expect(vi.mocked(execFile).mock.calls.length).toBeGreaterThan(openedBrowsers),
  );
  const [, args] = vi.mocked(execFile).mock.calls.at(-1) as unknown as [string, string[]];
  return args.find((arg) => arg.startsWith('http'))!;
}

async function hitCallback(query: string, init?: RequestInit): Promise<Response> {
  return vi.waitFor(() => fetch(`${CALLBACK_URL}${query}`, init));
}

async function completeAuth(mode: AuthMode): Promise<string> {
  const result = authenticate({ mode });
  const authUrl = await waitForOpenedUrl();
  await hitCallback('?code=test-code');
  await result;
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
      const result = authenticate({ mode: 'login' });
      const authUrl = await waitForOpenedUrl();
      const response = await hitCallback('?error=invalid_request', { redirect: 'manual' });
      const retryUrl = response.headers.get('location')!;
      await hitCallback('?code=test-code');
      await result;

      // Assert
      expect(authUrl).toContain('organization=org_123');
      expect(response.status).toBe(302);
      expect(retryUrl).toContain('/authorize?');
      expect(retryUrl).not.toContain('organization=');
    });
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
    const result = authenticate({ mode: 'login', organization: 'new-workspace' });
    const authUrl = new URL(await waitForOpenedUrl());
    await hitCallback('?code=test-code');
    await result;

    // Assert
    expect(authUrl.searchParams.get('organization')).toBe('new-workspace');
    expect(authUrl.searchParams.has('screen_hint')).toBe(false);
    expect(readCredentials()?.organization).toBe('org_new');
  });
});
