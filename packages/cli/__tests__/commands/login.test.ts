import { JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import {
  apiClientTokenResponse,
  http,
  HttpResponse,
  server,
  tokenResponse,
} from '@spotify-confidence/testing';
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

describe('login --device', () => {
  it('prints verification URI and code with --no-wait --json, then completes with --finish', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    const jwt = buildTestJwt({
      region: 'EU',
      [JWT_CLAIMS.organization]: 'acme-device',
      [JWT_CLAIMS.accountName]: 'Acme',
    });
    server.use(
      http.post(/\/v1\/device:authorize$/, () =>
        HttpResponse.json({
          deviceCode: 'dev-cli-1',
          userCode: 'COUCH-42',
          verificationUri: 'https://app.confidence.spotify.com/device',
          verificationUriComplete: 'https://app.confidence.spotify.com/device?code=COUCH-42',
          expiresIn: 1800,
          interval: 1,
        }),
      ),
      http.post(/\/v1\/device:token$/, () => HttpResponse.json({ accessToken: jwt })),
    );
    using startOut = captureOutput();

    // Act
    await run(['login', '--device', '--no-wait', '--json']);
    using finishOut = captureOutput();
    await run(['login', '--device', '--finish', '--no-wait', '--json']);

    // Assert
    const startParsed = JSON.parse(startOut.stdout);
    expect(startParsed.data).toMatchObject({
      userCode: 'COUCH-42',
      verificationUriComplete: 'https://app.confidence.spotify.com/device?code=COUCH-42',
      nextCommand: 'confidence login --device --finish',
    });
    const finishParsed = JSON.parse(finishOut.stdout);
    expect(finishParsed.data).toEqual({ workspace: 'Acme', region: 'EU' });
  });
});
