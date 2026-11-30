import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { getConfigDir } from '@spotify-confidence/core';
import type { AuthResult } from '@spotify-confidence/core';
import { signupCommand } from '@commands/signup.js';
import { captureOutput } from '../helpers/capture.js';
import { createRunner } from '../helpers/run-command.js';
import { simulateTTY } from '../helpers/simulate-tty.js';
import { saveEnv } from '../helpers/env.js';

const mockConfirm = vi.fn<() => Promise<boolean>>();
const mockAuthenticate = vi.fn<(opts: { mode: string; profile?: string }) => Promise<AuthResult>>();

vi.mock('@inquirer/confirm', () => ({ default: () => mockConfirm() }));
vi.mock('@spotify-confidence/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@spotify-confidence/core')>();
  return {
    ...actual,
    authenticate: (opts: { mode: string; profile?: string }) => mockAuthenticate(opts),
  };
});

const run = createRunner(signupCommand);

const AUTH_RESULT: AuthResult = {
  accessToken: 'tok',
  region: 'EU',
  workspace: 'new@example.com',
};

afterEach(() => {
  mockConfirm.mockReset();
  mockAuthenticate.mockReset();
  process.exitCode = undefined;
});

describe('signup', () => {
  it('runs the browser flow in signup mode', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    mockAuthenticate.mockResolvedValue(AUTH_RESULT);

    await run(['signup']);

    expect(mockAuthenticate).toHaveBeenCalledWith(expect.objectContaining({ mode: 'signup' }));
    expect(output.stdout).toContain('Account created. Signed in as new@example.com (EU)');
  });

  it('passes the selected profile through', async () => {
    using _auth = prepareAuthTokens('none');
    using _output = captureOutput();
    mockAuthenticate.mockResolvedValue(AUTH_RESULT);

    await run(['signup', '--profile', 'staging']);

    expect(mockAuthenticate).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'signup', profile: 'staging' }),
    );
  });

  it('reports failures and sets a non-zero exit code', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    mockAuthenticate.mockRejectedValue(new Error('access_denied'));

    await run(['signup']);

    expect(output.stderr).toContain('Sign-up failed: access_denied');
    expect(process.exitCode).toBe(1);
  });

  it('prints the planned action in dry-run mode without authenticating', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['signup', '--dry-run']);

    expect(output.stdout).toContain('"action": "signup"');
    expect(mockAuthenticate).not.toHaveBeenCalled();
  });

  it('does not treat CONFIDENCE_TOKEN as saved credentials, but warns it still overrides', async () => {
    using _auth = prepareAuthTokens('none');
    using _env = saveEnv('CONFIDENCE_TOKEN');
    using _tty = simulateTTY(false);
    using output = captureOutput();
    process.env.CONFIDENCE_TOKEN = 'env-token';
    mockAuthenticate.mockResolvedValue(AUTH_RESULT);

    await run(['signup']);

    expect(mockAuthenticate).toHaveBeenCalled();
    expect(output.stderr).toContain('CONFIDENCE_TOKEN is set and overrides saved credentials');
  });

  describe('when already signed in', () => {
    it('still asks when the saved token is malformed', async () => {
      using _auth = prepareAuthTokens('none');
      using _tty = simulateTTY(true);
      using output = captureOutput();
      writeFileSync(
        join(getConfigDir(), 'credentials.json'),
        JSON.stringify({ accessToken: 'not-a-jwt' }),
      );
      mockConfirm.mockResolvedValue(false);

      await run(['signup']);

      expect(mockConfirm).toHaveBeenCalled();
      expect(output.stdout).toContain('Aborted.');
    });

    it('asks before replacing credentials and aborts when declined', async () => {
      using _auth = prepareAuthTokens('valid');
      using _tty = simulateTTY(true);
      using output = captureOutput();
      mockConfirm.mockResolvedValue(false);

      await run(['signup']);

      expect(mockConfirm).toHaveBeenCalled();
      expect(mockAuthenticate).not.toHaveBeenCalled();
      expect(output.stdout).toContain('Aborted.');
    });

    it('continues when confirmed', async () => {
      using _auth = prepareAuthTokens('valid');
      using _tty = simulateTTY(true);
      using _output = captureOutput();
      mockConfirm.mockResolvedValue(true);
      mockAuthenticate.mockResolvedValue(AUTH_RESULT);

      await run(['signup']);

      expect(mockAuthenticate).toHaveBeenCalled();
    });

    it('fails without a TTY unless --force is set', async () => {
      using _auth = prepareAuthTokens('valid');
      using _tty = simulateTTY(false);
      using output = captureOutput();

      await run(['signup']);

      expect(output.stderr).toContain('Use --force to replace these credentials');
      expect(mockAuthenticate).not.toHaveBeenCalled();
    });

    it('skips the prompt with --force', async () => {
      using _auth = prepareAuthTokens('valid');
      using _tty = simulateTTY(false);
      using _output = captureOutput();
      mockAuthenticate.mockResolvedValue(AUTH_RESULT);

      await run(['signup', '--force']);

      expect(mockConfirm).not.toHaveBeenCalled();
      expect(mockAuthenticate).toHaveBeenCalled();
    });
  });
});
