import { JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import { apiClientTokenResponse, http, HttpResponse, server } from '@spotify-confidence/testing';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { captureOutput } from '../helpers/capture.js';
import { runCli as run } from '../helpers/run-command.js';

describe('login (hosted /device default)', () => {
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
      http.post(/\/v1\/device:token$/, () =>
        HttpResponse.json({ accessToken: jwt, refreshToken: 'rt-1' }),
      ),
    );
    using startOut = captureOutput();

    // Act
    await run(['login', '--no-wait', '--json']);
    using finishOut = captureOutput();
    await run(['login', '--finish', '--no-wait', '--json']);

    // Assert
    const startParsed = JSON.parse(startOut.stdout);
    expect(startParsed.data).toMatchObject({
      userCode: 'COUCH-42',
      verificationUriComplete: 'https://app.confidence.spotify.com/device?code=COUCH-42',
      nextCommand: 'confidence login --finish',
    });
    const finishParsed = JSON.parse(finishOut.stdout);
    expect(finishParsed.data).toEqual({ workspace: 'Acme', region: 'EU' });
  });

  it('fails with a clear error when --finish is given without a waiting sign-in', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['login', '--finish', '--no-wait']);

    expect(process.exitCode).toBe(1);
    expect(output.stderr).toContain('No device sign-in is waiting');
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

    await run(['login', '--client-id', 'cid-test', '--client-secret', 'csec-test', '--json']);

    expect(JSON.parse(output.stdout).data).toEqual({ workspace: 'acme', region: 'EU' });
  });

  it('fails clearly when only --client-id is passed', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['login', '--client-id', 'cid-test']);

    expect(output.stderr).toContain('Provide both --client-id and --client-secret');
  });
});
