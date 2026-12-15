import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CREDENTIALS_FILE } from '@spotify-confidence/shared-kernel';
import { getConfigDir } from '@spotify-confidence/core';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { captureOutput } from '../helpers/capture.js';
import { runCli as run } from '../helpers/run-command.js';

describe('logout', () => {
  it('removes stored credentials and confirms', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['logout']);

    expect(existsSync(join(getConfigDir(), CREDENTIALS_FILE))).toBe(false);
    expect(output.stderr + output.stdout).toContain('Logged out.');
  });

  it('confirms even when already logged out', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['logout']);

    expect(output.stderr + output.stdout).toContain('Logged out.');
  });

  it('confirms local logout with JSON output', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    // Act
    await run(['logout', '--json']);

    // Assert
    expect(existsSync(join(getConfigDir(), CREDENTIALS_FILE))).toBe(false);
    expect(JSON.parse(output.stdout).data).toEqual({ message: 'Logged out.' });
  });
});
