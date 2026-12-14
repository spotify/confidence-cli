import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CREDENTIALS_FILE } from '@spotify-confidence/shared-kernel';
import { getConfigDir } from '@spotify-confidence/core';
import { http, HttpResponse, server } from '@spotify-confidence/testing';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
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

  it('revokes device refresh tokens before clearing local credentials', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    writeFileSync(
      join(getConfigDir(), CREDENTIALS_FILE),
      JSON.stringify({
        accessToken: buildTestJwt({}),
        refreshToken: 'rt-device-1',
        authSource: 'device',
      }),
      { mode: 0o600 },
    );
    let revokedToken: string | undefined;
    server.use(
      http.post(/\/v1\/device:revoke$/, async ({ request }) => {
        const body = (await request.json()) as { refreshToken?: string };
        revokedToken = body.refreshToken;
        return HttpResponse.json({});
      }),
    );
    using output = captureOutput();

    // Act
    await run(['logout']);

    // Assert
    expect(revokedToken).toBe('rt-device-1');
    expect(existsSync(join(getConfigDir(), CREDENTIALS_FILE))).toBe(false);
    expect(output.stdout).toContain('Logged out.');
  });
});
