import {
  API_CLIENT_TOKEN_URL,
  JWT_CLAIMS,
  ONBOARDING_BASE_URL,
  ONBOARDING_BOOTSTRAP_PATH,
} from '@spotify-confidence/shared-kernel';
import { readCredentials } from '@spotify-confidence/core';
import {
  apiClientTokenResponse,
  countryCheck,
  http,
  HttpResponse,
  server,
} from '@spotify-confidence/testing';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { captureOutput } from '../helpers/capture.js';
import { runCli as run } from '../helpers/run-command.js';

const BOOTSTRAP_URL = `${ONBOARDING_BASE_URL}${ONBOARDING_BOOTSTRAP_PATH}`;

describe('bootstrap', () => {
  it('bootstraps an unclaimed workspace, exchanges API client credentials, and prints the claim notice', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    const jwt = buildTestJwt({
      region: 'EU',
      [JWT_CLAIMS.organization]: 'acme-1',
      [JWT_CLAIMS.accountName]: 'Acme',
    });
    let capturedBody: unknown;
    server.use(
      countryCheck(true),
      http.post(BOOTSTRAP_URL, async ({ request }) => {
        capturedBody = await request.json();
        return HttpResponse.json({
          account: {
            name: 'accounts/acme-1',
            loginId: 'acme-1',
            displayName: 'Acme',
            mustClaimBy: '2026-12-15T12:00:00Z',
          },
          apiClient: { clientId: 'cid-boot', clientSecret: 'csec-boot' },
          flagClient: { name: 'clients/default', clientSecret: 'fsec-boot' },
        });
      }),
      apiClientTokenResponse(jwt),
    );
    using output = captureOutput();

    // Act
    await run([
      'bootstrap',
      '--org',
      'Acme',
      '--email',
      'dev@acme.com',
      '--region',
      'EU',
      '--json',
    ]);

    // Assert
    expect(capturedBody).toEqual({
      displayName: 'Acme',
      email: 'dev@acme.com',
      region: 'REGION_EU',
      companyWebsite: 'https://acme.com',
    });
    const parsed = JSON.parse(output.stdout);
    expect(parsed.data).toMatchObject({
      workspace: 'acme-1',
      displayName: 'Acme',
      region: 'EU',
      email: 'dev@acme.com',
      mustClaimBy: '2026-12-15T12:00:00Z',
      flagClient: { name: 'clients/default', clientSecret: 'fsec-boot' },
    });
    expect(parsed.data.claimNotice).toContain('dev@acme.com');
    expect(parsed.data.claimNotice).toContain('24 hours');
    expect(readCredentials()).toMatchObject({
      accessToken: jwt,
      apiClient: { clientId: 'cid-boot', clientSecret: 'csec-boot' },
    });
  });

  it('keeps root help limited to available agent commands', async () => {
    const help = await run(['--help']);

    expect(help).toContain('login --help');
    expect(help).not.toMatch(/bootstrap|--no-wait|flags eval/);
    expect(await run(['bootstrap', '--help'])).toContain('Unreleased');
  });

  it('warns to check email when creation returns an incomplete response', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    server.use(
      countryCheck(true),
      http.post(BOOTSTRAP_URL, () => HttpResponse.json({})),
    );
    using output = captureOutput();

    // Act
    await run(['bootstrap', '--org', 'Acme', '--email', 'dev@acme.com']);

    // Assert
    expect(output.stderr).toContain('Check your email');
    expect(process.exitCode).toBe(1);
    expect(readCredentials()).toBeNull();
  });

  it('preserves claim instructions when sign-in fails after creation', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    server.use(
      countryCheck(true),
      http.post(BOOTSTRAP_URL, () =>
        HttpResponse.json({
          account: { name: 'accounts/acme', loginId: 'acme', displayName: 'Acme' },
          apiClient: { clientId: 'cid-boot', clientSecret: 'fake' },
        }),
      ),
      http.post(API_CLIENT_TOKEN_URL, () => new HttpResponse(null, { status: 503 })),
    );
    using output = captureOutput();

    // Act
    await run(['bootstrap', '--org', 'Acme', '--email', 'dev@acme.com', '--json']);

    // Assert
    expect(process.exitCode).toBe(1);
    expect(output.stderr).toContain('Workspace created');
    expect(output.stderr).toContain('24 hours');
    expect(output.stderr).toContain('confidence login');
    expect(readCredentials()).toBeNull();
  });

  it('refuses to overwrite existing credentials without --force', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['bootstrap', '--org', 'Acme', '--email', 'dev@acme.com']);

    expect(output.stderr).toContain('--force');
  });

  it('supports --dry-run without sending any requests', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['bootstrap', '--org', 'Acme', '--email', 'dev@acme.com', '--dry-run', '--json']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed).toMatchObject({
      action: 'bootstrap',
      request: {
        displayName: 'Acme',
        email: 'dev@acme.com',
        region: 'REGION_EU',
        companyWebsite: 'https://acme.com',
      },
    });
  });

  it('reports rate-limited bootstrap responses cleanly', async () => {
    using _auth = prepareAuthTokens('none');
    server.use(
      countryCheck(true),
      http.post(BOOTSTRAP_URL, () => HttpResponse.json({ message: 'Slow down' }, { status: 429 })),
    );
    using output = captureOutput();

    await run(['bootstrap', '--org', 'Acme', '--email', 'dev@acme.com']);

    expect(output.stderr).toContain('Too many bootstrap attempts');
  });
});
