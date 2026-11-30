import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CREDENTIALS_FILE } from '@spotify-confidence/shared-kernel';
import { getConfigDir } from '@spotify-confidence/core';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { logoutCommand } from '@commands/logout.js';
import { captureOutput } from '../helpers/capture.js';
import { createRunner } from '../helpers/run-command.js';

const run = createRunner(logoutCommand);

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
});
