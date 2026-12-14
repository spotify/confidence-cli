import { JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import { apiClientTokenResponse, server } from '@spotify-confidence/testing';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { captureOutput } from '../helpers/capture.js';
import { runCli as run } from '../helpers/run-command.js';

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
