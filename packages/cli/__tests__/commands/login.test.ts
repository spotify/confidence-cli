import { describe, it, expect } from 'bun:test';
import { readCredentials } from '@spotify-confidence/core';
import { JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import {
  approveDeviceLogin,
  DEVICE_CODE_URL,
  http,
  HttpResponse,
  server,
  tokenError,
} from '@spotify-confidence/testing';
import {
  buildTestJwt,
  deviceAuthorization,
  prepareAuthTokens,
} from '@spotify-confidence/testing/auth';
import { captureOutput } from '../helpers/capture.js';
import { runCli as run } from '../helpers/run-command.js';
import { simulateTTY } from '../helpers/simulate-tty.js';

async function runLogin(...args: string[]) {
  using output = captureOutput();
  await run(['login', ...args]);
  return { stdout: output.stdout, stderr: output.stderr, exitCode: process.exitCode };
}

describe('login', () => {
  it('returns only public verification details and a runnable continuation for the selected profile', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    const previous = readCredentials();
    const token = approveDeviceLogin();

    // Act
    const start = await runLogin('--no-wait', '--profile=work', '--json');
    const { data } = JSON.parse(start.stdout);

    // Assert
    expect(data).toEqual({
      userCode: 'TEST-CODE',
      verificationUri: 'https://auth.confidence.dev/activate',
      verificationUriComplete: 'https://auth.confidence.dev/activate?user_code=TEST-CODE',
      expiresIn: 1800,
      nextCommand: 'confidence login --finish --profile=work',
    });
    expect(readCredentials('work')).toBeNull();
    const finish = await runLogin(...data.nextCommand.split(' ').slice(2), '--json');
    expect(JSON.parse(finish.stdout)).toEqual({
      data: { workspace: 'accounts/acme', region: 'EU' },
    });
    expect(readCredentials('work')?.accessToken).toBe(token);
    expect(readCredentials()).toEqual(previous);
  });

  it('keeps blocking JSON parseable and shows the public prompt only on stderr', async () => {
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    approveDeviceLogin(
      buildTestJwt({ [JWT_CLAIMS.region]: 'US', [JWT_CLAIMS.accountName]: 'Acme' }),
    );

    await run(['login', '--json', '--no-browser']);

    expect(JSON.parse(output.stdout)).toEqual({ data: { workspace: 'Acme', region: 'US' } });
    expect(output.stderr).toContain('https://auth.confidence.dev/activate?user_code=TEST-CODE');
    expect(output.stderr).not.toContain(deviceAuthorization().device_code);
  });

  it('cancels only the selected pending login on logout', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    const token = approveDeviceLogin();
    await run(['login', '--no-wait']);
    server.use(
      http.post(DEVICE_CODE_URL, () =>
        HttpResponse.json(deviceAuthorization({ device_code: 'work-device' })),
      ),
    );
    await run(['login', '--no-wait', '--profile=work']);

    // Act
    await run(['logout', '--profile=work']);
    await run(['login', '--finish', '--profile=work']);
    await run(['login', '--finish']);

    // Assert
    expect(output.stderr).toContain('No device sign-in is waiting');
    expect(output.stderr).toContain('Run `confidence login --profile=work`.');
    expect(readCredentials('work')).toBeNull();
    expect(readCredentials()?.accessToken).toBe(token);
  });

  it('keeps a pending single check resumable and prints the profile-aware retry on stderr', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    approveDeviceLogin();
    server.use(tokenError(400, { error: 'authorization_pending' }));
    const start = await runLogin('--no-wait', '--profile=work', '--output=plain');

    // Act
    const pending = await runLogin('--finish', '--no-wait', '--profile=work', '--json');
    const token = approveDeviceLogin();
    await runLogin('--finish', '--profile=work');

    // Assert
    expect(start.stdout).toContain('confidence login --finish --profile=work');
    expect(pending.exitCode).toBe(1);
    expect(pending.stdout).toBe('');
    expect(pending.stderr).toContain('Still waiting for approval');
    expect(pending.stderr).toContain('Run `confidence login --finish --profile=work`.');
    expect(readCredentials('work')?.accessToken).toBe(token);
  });

  it('fails with a clear error when --finish is given without a waiting sign-in', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['login', '--finish', '--no-wait']);

    expect(process.exitCode).toBe(1);
    expect(output.stderr).toContain('No device sign-in is waiting');
  });
});
