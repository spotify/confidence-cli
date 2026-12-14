import { JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import { apiClientTokenResponse, server, userinfoResponse } from '@spotify-confidence/testing';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { captureOutput } from '../helpers/capture.js';
import { runCli as run } from '../helpers/run-command.js';

describe('whoami', () => {
  it('prints user info when logged in', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['whoami']);

    expect(output.stdout).toContain('existing@example.com');
    expect(process.exitCode).not.toBe(1);
  });

  it('shows the email from the auth server, which access tokens do not carry', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    server.use(userinfoResponse('someone@example.com'));

    await run(['whoami']);

    expect(output.stdout).toContain('someone@example.com');
  });

  it('fails with expired message when token is expired', async () => {
    using _auth = prepareAuthTokens('expired');
    using output = captureOutput();

    await run(['whoami']);

    expect(output.stderr).toContain('Run "confidence login"');
    expect(process.exitCode).toBe(1);
  });

  it('fails with not-logged-in message when no credentials exist', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['whoami']);

    expect(output.stderr).toContain('Not logged in');
    expect(process.exitCode).toBe(1);
  });

  it('never triggers a browser login', async () => {
    using _auth = prepareAuthTokens('expired');
    using output = captureOutput();

    await run(['whoami']);

    expect(output.stdout).not.toContain('Signing in');
  });

  it('shows authType and clientId for API client sessions instead of unknown email', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    const jwt = buildTestJwt({
      region: 'EU',
      [JWT_CLAIMS.organization]: 'acme-1',
      [JWT_CLAIMS.accountName]: 'Acme',
    });
    server.use(apiClientTokenResponse(jwt));
    using loginOut = captureOutput();
    await run(['login', '--client-id', 'cid-whoami', '--client-secret', 'csec-whoami', '--json']);
    expect(JSON.parse(loginOut.stdout).data).toEqual({ workspace: 'Acme', region: 'EU' });
    using output = captureOutput();

    // Act
    await run(['whoami', '--json']);

    // Assert
    const parsed = JSON.parse(output.stdout);
    expect(parsed.data).toMatchObject({
      authType: 'api-client',
      clientId: 'cid-whoami',
      organization: 'acme-1',
      region: 'EU',
      workspace: 'Acme',
    });
    expect(parsed.data.email).toBeUndefined();
  });
});
