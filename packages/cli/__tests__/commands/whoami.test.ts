import { describe, it, expect } from 'bun:test';
import { server, userinfoResponse } from '@spotify-confidence/testing';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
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

  it('suggests login for the missing profile even when the default is signed in', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['whoami', '--profile=work']);

    expect(output.stderr).toContain('Not logged in. Run "confidence login --profile=work"');
    expect(process.exitCode).toBe(1);
  });

  it('never triggers a browser login', async () => {
    using _auth = prepareAuthTokens('expired');
    using output = captureOutput();

    await run(['whoami']);

    expect(output.stdout).not.toContain('Opening browser');
  });
});
