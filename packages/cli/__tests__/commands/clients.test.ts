import { describe, it, expect } from 'bun:test';
import { restRequests, restReturns } from '@spotify-confidence/testing';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { captureOutput } from '../helpers/capture.js';
import { itRequiresLogin } from '../helpers/requires-login.js';
import { runCli as sut } from '../helpers/run-command.js';

const CREDENTIALS = {
  clientCredentials: [
    {
      name: 'clients/web/credentials/c1',
      displayName: 'Production',
      clientSecret: { secret: 'abcdefghijklmnop' },
    },
  ],
};

describe('clients list', () => {
  it('shows the clients as a table', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('iam', 'GET /v1/clients', {
      body: { clients: [{ name: 'clients/web', displayName: 'web-app' }] },
    });

    await sut(['clients', 'list', '--output', 'table']);

    expect(output.stdout).toMatch(/clients\/web.*web-app/u);
  });
});

describe('clients get', () => {
  it('shows the client', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('iam', 'GET /v1/clients/web', {
      body: { name: 'clients/web', displayName: 'web-app' },
    });

    await sut(['clients', 'get', '--name', 'clients/web', '--json']);

    expect(JSON.parse(output.stdout).data).toEqual({ name: 'clients/web', displayName: 'web-app' });
  });

  it('rejects a name that is not a client', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await sut(['clients', 'get', '--name', 'flags/web']);

    expect(output.stderr).toContain('clients/<id>');
    expect(process.exitCode).toBe(1);
  });
});

describe('clients credentials list', () => {
  it('masks secrets except their last four characters', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('iam', 'GET /v1/clients/web/credentials', { body: CREDENTIALS });

    await sut(['clients', 'credentials', 'list', '--client', 'clients/web', '--output', 'table']);

    expect(output.stdout).toContain('********mnop');
    expect(output.stdout).not.toContain('abcdefghijklmnop');
  });

  it('masks secrets in JSON output too', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('iam', 'GET /v1/clients/web/credentials', { body: CREDENTIALS });

    await sut(['clients', 'credentials', 'list', '--client', 'clients/web', '--json']);

    expect(output.stdout).not.toContain('abcdefghijklmnop');
  });

  it('prints secrets in full with --show-secrets', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('iam', 'GET /v1/clients/web/credentials', { body: CREDENTIALS });

    await sut([
      'clients',
      'credentials',
      'list',
      '--client',
      'clients/web',
      '--show-secrets',
      '--json',
    ]);

    expect(JSON.parse(output.stdout).data.clientCredentials[0].clientSecret.secret).toBe(
      'abcdefghijklmnop',
    );
  });

  it('finds the client by display name', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('iam', 'GET /v1/clients', {
      body: { clients: [{ name: 'clients/web', displayName: 'web-app' }] },
    });
    restReturns('iam', 'GET /v1/clients/web/credentials', { body: CREDENTIALS });

    // Act
    await sut(['clients', 'credentials', 'list', '--client', 'web-app', '--output', 'table']);

    // Assert
    expect(output.stdout).toContain('Production');
  });

  it('prints the request in dry-run mode without sending', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await sut(['clients', 'credentials', 'list', '--client', 'clients/web', '--dry-run']);

    expect(JSON.parse(output.stdout).request.path).toBe('/v1/clients/web/credentials');
    expect(restRequests('iam')).toHaveLength(0);
  });
});

itRequiresLogin(sut, [
  ['clients', 'list'],
  ['clients', 'get', '--name', 'clients/web'],
  ['clients', 'credentials', 'list', '--client', 'clients/web'],
]);
