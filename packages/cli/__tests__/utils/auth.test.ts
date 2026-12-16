import { JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import { prepareAuthTokens, buildTestJwt } from '@spotify-confidence/testing/auth';
import { http, HttpResponse, server, tokenResponse, tokenError } from '@spotify-confidence/testing';
import { captureOutput } from '../helpers/capture.js';
import { simulateTTY } from '../helpers/simulate-tty.js';

import { readCredentials } from '@spotify-confidence/core';
import { tryResolveAuth } from '@utils/auth.js';

function approveDeviceLogin(accessToken: string) {
  server.use(
    http.post(/\/oauth\/device\/code$/, () =>
      HttpResponse.json({
        device_code: 'private-code',
        user_code: 'TEST-CODE',
        verification_uri: 'https://auth.confidence.dev/activate',
      }),
    ),
    http.post(/\/oauth\/token$/, async ({ request }) => {
      const grant = new URLSearchParams(await request.clone().text()).get('grant_type');
      if (!grant?.endsWith(':device_code')) return undefined;
      return HttpResponse.json({ access_token: accessToken });
    }),
  );
}

beforeEach(() => vi.stubEnv('BROWSER', 'none'));
afterEach(() => vi.unstubAllEnvs());

describe('resolveToken', () => {
  it('returns a valid persisted token without triggering login', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    const sut = await tryResolveAuth();

    expect(sut).toBeTruthy();
    expect(output.stdout).toBe('');
  });

  it('refreshes an expired token when refresh token is available', async () => {
    using _auth = prepareAuthTokens('stale');
    using output = captureOutput();
    const freshToken = buildTestJwt({ email: 'refreshed@example.com' });
    server.use(tokenResponse(freshToken));

    const sut = await tryResolveAuth();

    expect(sut).toBe(freshToken);
    expect(output.stdout).toBe('');
  });

  it('triggers interactive login when not logged in and TTY is available', async () => {
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    const freshToken = buildTestJwt({
      email: 'new@example.com',
      [JWT_CLAIMS.accountName]: 'accounts/new',
    });
    approveDeviceLogin(freshToken);

    const sut = await tryResolveAuth();

    expect(sut).toBe(freshToken);
    expect(output.stdout).toBe('');
    expect(output.stderr).toContain('https://auth.confidence.dev/activate?user_code=TEST-CODE');
    expect(output.stderr).not.toContain('private-code');
  });

  it('triggers login after refresh failure in interactive mode', async () => {
    using _auth = prepareAuthTokens('stale');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    server.use(tokenError());
    const freshToken = buildTestJwt({
      email: 'reauth@example.com',
      [JWT_CLAIMS.accountName]: 'accounts/reauth',
    });
    approveDeviceLogin(freshToken);

    const sut = await tryResolveAuth();

    expect(sut).toBe(freshToken);
    expect(output.stderr).toContain('Session expired');
    expect(output.stderr).toContain('TEST-CODE');
  });

  it('fails with error in non-interactive mode when not logged in', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    const sut = await tryResolveAuth();

    expect(sut).toBeNull();
    expect(output.stderr).toContain('Not logged in');
  });

  it('fails with error in non-interactive mode when token is expired', async () => {
    using _auth = prepareAuthTokens('expired');
    using output = captureOutput();

    const sut = await tryResolveAuth();

    expect(sut).toBeNull();
    expect(output.stderr).toContain('Token expired');
  });

  it('reports login failure when authentication throws', async () => {
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    server.use(http.post(/\/oauth\/device\/code$/, () => new HttpResponse(null, { status: 503 })));

    const sut = await tryResolveAuth();

    expect(sut).toBeNull();
    expect(output.stderr).toContain('Login failed');
  });

  it('saves headless setup approval only to the requested profile', async () => {
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(false);
    using output = captureOutput();
    const freshToken = buildTestJwt({ [JWT_CLAIMS.accountName]: 'accounts/test' });
    approveDeviceLogin(freshToken);

    await tryResolveAuth('staging', { loginWhenNonInteractive: true });

    expect(output.stderr).toContain('TEST-CODE');
    expect(readCredentials('staging')?.accessToken).toBe(freshToken);
    expect(readCredentials()).toBeNull();
  });
});
