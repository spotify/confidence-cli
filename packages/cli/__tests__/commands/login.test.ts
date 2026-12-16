import { JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import { http, HttpResponse, server } from '@spotify-confidence/testing';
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
      http.post(/\/oauth\/device\/code$/, () =>
        HttpResponse.json({
          device_code: 'dev-cli-1',
          user_code: 'COUCH-42',
          verification_uri: 'https://auth.confidence.dev/activate',
          verification_uri_complete: 'https://auth.confidence.dev/activate?user_code=COUCH-42',
          expires_in: 1800,
          interval: 1,
        }),
      ),
      http.post(/\/oauth\/token$/, () => HttpResponse.json({ access_token: jwt })),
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
      verificationUriComplete: 'https://auth.confidence.dev/activate?user_code=COUCH-42',
      nextCommand: 'confidence login --finish',
    });
    const finishParsed = JSON.parse(finishOut.stdout);
    expect(finishParsed.data).toEqual({ workspace: 'Acme', region: 'EU' });
  });

  it('keeps blocking JSON output parseable and shows the prompt on stderr', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    server.use(
      http.post(/\/oauth\/device\/code$/, () =>
        HttpResponse.json({
          device_code: 'test',
          user_code: 'BCDF-GHJK',
          verification_uri: 'https://auth.confidence.dev/activate',
        }),
      ),
      http.post(/\/oauth\/token$/, () =>
        HttpResponse.json({
          access_token: buildTestJwt({
            [JWT_CLAIMS.region]: 'EU',
            [JWT_CLAIMS.accountName]: 'Acme',
          }),
        }),
      ),
    );

    await run(['login', '--json', '--no-browser']);

    expect(JSON.parse(output.stdout).data.region).toBe('EU');
    expect(output.stderr).toContain('BCDF-GHJK');
  });

  it('preserves the profile in the next command and cancels pending sign-in on logout', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    server.use(
      http.post(/\/oauth\/device\/code$/, () =>
        HttpResponse.json({
          device_code: 'test',
          user_code: 'BCDF-GHJK',
          verification_uri: 'https://auth.confidence.dev/activate',
        }),
      ),
    );

    await run(['login', '--no-wait', '--profile=work', '--json']);
    expect(JSON.parse(output.stdout).data.nextCommand).toBe(
      'confidence login --finish --profile=work',
    );
    await run(['logout', '--profile=work']);
    await run(['login', '--finish', '--profile=work']);

    expect(output.stderr).toContain('No device sign-in is waiting');
    expect(output.stderr).toContain('Run `confidence login --profile=work`.');
  });

  it('fails with a clear error when --finish is given without a waiting sign-in', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['login', '--finish', '--no-wait']);

    expect(process.exitCode).toBe(1);
    expect(output.stderr).toContain('No device sign-in is waiting');
  });
});
