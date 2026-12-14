import { JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import { apiClientTokenResponse, server, tokenResponse } from '@spotify-confidence/testing';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { captureOutput } from '../helpers/capture.js';
import { runCli as run } from '../helpers/run-command.js';

describe('login --no-wait / --code', () => {
  it('prints the sign-in URL and exits, then finishes with the pasted callback address', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    server.use(tokenResponse(buildTestJwt({ org_id: 'org_123', workspace: 'acme' })));
    using output = captureOutput();

    // Act
    await run(['login', '--no-wait']);
    await run(['login', '--code', 'localhost:8084/callback?code=test-code-from-browser']);

    // Assert
    const text = output.stderr + output.stdout;
    expect(text).toContain('/authorize?');
    expect(text).toContain('Authenticated as');
  });

  it('explains how to start when --code is given without a waiting sign-in', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['login', '--code', 'localhost:8084/callback?code=test-code-from-browser']);

    expect(output.stderr + output.stdout).toContain('confidence login --no-wait');
  });
});

describe('login --client-id / --client-secret', () => {
  it('signs in non-interactively with API client credentials', async () => {
    using _auth = prepareAuthTokens('none');
    const jwt = buildTestJwt({
      region: 'EU',
      [JWT_CLAIMS.organization]: 'acme',
      [JWT_CLAIMS.accountName]: 'acme',
    });
    server.use(apiClientTokenResponse(jwt));
    using output = captureOutput();

    await run(['login', '--client-id', 'cid-test', '--client-secret', 'csec-test']);

    expect(output.stdout).toContain('Authenticated as acme (EU)');
  });

  it('fails clearly when only --client-id is passed', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['login', '--client-id', 'cid-test']);

    expect(output.stderr).toContain('Provide both --client-id and --client-secret');
  });
});
