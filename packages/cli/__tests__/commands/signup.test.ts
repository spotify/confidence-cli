import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import confirm from '@inquirer/confirm';
import { getConfigDir, readCredentials } from '@spotify-confidence/core';
import { JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import { http, HttpResponse, server } from '@spotify-confidence/testing';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { captureOutput } from '../helpers/capture.js';
import { runCli } from '../helpers/run-command.js';
import { simulateTTY } from '../helpers/simulate-tty.js';

vi.mock('@inquirer/confirm', () => ({ default: vi.fn() }));

function approveDevice() {
  const accessToken = buildTestJwt({ [JWT_CLAIMS.accountName]: 'Acme', region: 'EU' });
  server.use(
    http.post(/\/oauth\/device\/code$/, () =>
      HttpResponse.json({
        device_code: 'device-signup',
        user_code: 'COUCH-42',
        verification_uri: 'https://auth.confidence.dev/activate',
        verification_uri_complete: 'https://auth.confidence.dev/activate?user_code=COUCH-42',
      }),
    ),
    http.post(/\/oauth\/token$/, () => HttpResponse.json({ access_token: accessToken })),
  );
  return accessToken;
}

afterEach(() => {
  vi.mocked(confirm).mockReset();
  vi.unstubAllEnvs();
});

describe('hosted signup', () => {
  it('directs the user to create the workspace in the browser and prints only the result as JSON', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    approveDevice();

    await runCli(['signup', '--no-browser', '--json']);

    expect(output.stderr).toContain('COUCH-42');
    expect(output.stderr).toContain('Create your workspace at');
    expect(JSON.parse(output.stdout).data).toEqual({ workspace: 'Acme', region: 'EU' });
  });

  it('starts and finishes signup in the chosen profile without replacing the default', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    const original = readCredentials();
    const token = approveDevice();

    // Act
    await runCli(['signup', '--no-wait', '--profile=work', '--json']);

    // Assert
    expect(JSON.parse(output.stdout).data).toMatchObject({
      userCode: 'COUCH-42',
      nextCommand: 'confidence login --finish --profile=work',
    });
    expect(readCredentials('work')).toBeNull();

    await runCli(['signup', '--finish', '--no-wait', '--profile=work']);

    expect(readCredentials('work')?.accessToken).toBe(token);
    expect(readCredentials()).toEqual(original);
  });

  it('shows device options but not retired workspace options in help', async () => {
    const help = await runCli(['signup', '--help']);

    expect(help).toContain('--browser');
    expect(help).toContain('--finish');
    expect(help).not.toMatch(/--(display-name|region|admin-email)/);
  });

  it.each(['display-name', 'region', 'admin-email'])(
    'explains how to migrate --%s',
    async (option) => {
      using _auth = prepareAuthTokens('none');
      using output = captureOutput();

      await runCli(['signup', `--${option}=old`]);

      expect(process.exitCode).toBe(1);
      expect(output.stderr).toContain(`Remove --${option}`);
      expect(output.stderr).toContain('create your workspace in the browser');
    },
  );

  it('previews signup without prompting to replace credentials', async () => {
    using _auth = prepareAuthTokens('valid');
    using _tty = simulateTTY(true);
    using output = captureOutput();

    await runCli(['signup', '--dry-run']);

    expect(JSON.parse(output.stdout)).toMatchObject({ action: 'signup', mode: 'device' });
    expect(confirm).not.toHaveBeenCalled();
  });

  it('reports an invalid profile name', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await runCli(['signup', '--profile', 'Not Valid']);

    expect(output.stderr).toContain('Only lowercase letters');
    expect(process.exitCode).toBe(1);
  });

  it('refuses to replace saved credentials without a terminal', async () => {
    using _auth = prepareAuthTokens('valid');
    using _tty = simulateTTY(false);
    using output = captureOutput();

    await runCli(['signup', '--no-wait']);

    expect(output.stderr).toContain('Use --force to replace these credentials');
    expect(process.exitCode).toBe(1);
  });

  it('replaces saved credentials with --force', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    const token = approveDevice();

    await runCli(['signup', '--force', '--no-browser']);

    expect(readCredentials()?.accessToken).toBe(token);
  });

  it('warns when CONFIDENCE_TOKEN overrides the saved credentials', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    vi.stubEnv('CONFIDENCE_TOKEN', 'env-token');
    approveDevice();

    // Act
    await runCli(['signup', '--no-browser']);

    // Assert
    expect(output.stderr).toContain('CONFIDENCE_TOKEN is set and overrides saved credentials');
  });

  it('asks before replacing even a malformed saved token and respects a refusal', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    writeFileSync(join(getConfigDir(), 'credentials.json'), JSON.stringify({ accessToken: 'x' }));
    vi.mocked(confirm).mockResolvedValue(false);

    // Act
    await runCli(['signup']);

    // Assert
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining('an existing account'),
        default: false,
      }),
    );
    expect(output.stdout).toContain('Sign-up cancelled.');
    expect(readCredentials()?.accessToken).toBe('x');
  });

  it('treats Ctrl+C during confirmation as cancellation', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    vi.mocked(confirm).mockRejectedValue(Object.assign(new Error(), { name: 'ExitPromptError' }));

    // Act
    await runCli(['signup']);

    // Assert
    expect(output.stdout).toContain('Sign-up cancelled.');
    expect(process.exitCode).toBe(130);
  });
});
