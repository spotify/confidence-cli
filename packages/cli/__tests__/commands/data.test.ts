import { describe, it, expect } from 'bun:test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { restRequests, restReturns } from '@spotify-confidence/testing';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { createConfigDir, writeJsonFile } from '@spotify-confidence/testing/scaffold';
import { captureOutput } from '../helpers/capture.js';
import { runCli as sut } from '../helpers/run-command.js';

describe('data command group', () => {
  it('is listed in the root help', async () => {
    using _auth = prepareAuthTokens('none');

    const output = await sut(['--help']);

    expect(output).toContain('confidence data');
  });

  it('shows guidance when invoked without a subcommand', async () => {
    const output = await sut(['data']);

    expect(output).toContain('confidence data --help');
  });

  it('rejects unknown subcommands', async () => {
    const output = await sut(['data', 'invented']);

    expect(output).toContain('Unknown argument: invented');
  });
});

describe.each([
  { args: ['data', 'fact-tables'], collection: 'factTables' },
  { args: ['data', 'dimension-tables'], collection: 'dimensionTables' },
  { args: ['data', 'entities'], collection: 'entities' },
  { args: ['warehouse'], collection: 'dataWarehouses' },
])('$args list and get', ({ args, collection }) => {
  it('lists one page and keeps the page token', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    const resource = { name: `${collection}/a`, extra: 'kept' };
    restReturns('metrics', `GET /v1/${collection}`, {
      body: { [collection]: [resource], nextPageToken: 'next' },
    });

    // Act
    await sut([...args, 'list', '--json']);

    // Assert
    expect(JSON.parse(output.stdout)).toEqual({
      data: { [collection]: [resource], nextPageToken: 'next' },
    });
  });

  it('gets a resource by qualified name', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', `GET /v1/${collection}/a`, { body: { name: `${collection}/a` } });

    // Act
    await sut([...args, 'get', '--name', `${collection}/a`, '--json']);

    // Assert
    expect(JSON.parse(output.stdout)).toEqual({ data: { name: `${collection}/a` } });
  });
});

describe('data list', () => {
  it('follows every page with --all and drops the final token', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'GET /v1/entities', ({ params }) => ({
      body:
        params.pageToken === 'p2'
          ? { entities: [{ name: 'entities/b' }] }
          : { entities: [{ name: 'entities/a' }], nextPageToken: 'p2' },
    }));

    // Act
    await sut(['data', 'entities', 'list', '--all', '--json']);

    // Assert
    expect(JSON.parse(output.stdout)).toEqual({
      data: { entities: [{ name: 'entities/a' }, { name: 'entities/b' }] },
    });
  });

  it('fails instead of looping on a repeated page token', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'GET /v1/entities', {
      body: { entities: [{ name: 'entities/a' }], nextPageToken: 'same' },
    });

    // Act
    await sut(['data', 'entities', 'list', '--all', '--json']);

    // Assert
    expect(output.stderr).toContain('repeated page token');
    expect(process.exitCode).toBe(1);
  });

  it('sends the filter flags for tables', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    const args = ['--filter', 'x', '--order-by', 'y', '--show-deleted'];

    await sut(['data', 'fact-tables', 'list', ...args]);

    expect(restRequests('metrics')[0].params).toEqual({
      filter: 'x',
      orderBy: 'y',
      showDeleted: 'true',
    });
  });

  it.each(['0', '1001'])('rejects --page-size %s before sending', async (size) => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await sut(['data', 'entities', 'list', '--page-size', size]);

    expect(output.stderr).toContain('--page-size');
    expect(restRequests('metrics')).toHaveLength(0);
  });
});

describe('data get', () => {
  it('fails when the response names a different resource', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'GET /v1/entities/a', { body: { name: 'entities/b' } });

    // Act
    await sut(['data', 'entities', 'get', '--name', 'entities/a']);

    // Assert
    expect(output.stderr).toContain('does not match');
    expect(process.exitCode).toBe(1);
  });

  it.each(['a', 'factTables/a', 'entities/../factTables', 'entities/a?x=1', 'entities/a/b'])(
    'rejects the name %j before sending',
    async (name) => {
      using _auth = prepareAuthTokens('valid');
      using output = captureOutput();

      await sut(['data', 'entities', 'get', '--name', name]);

      expect(output.stderr).toContain('entities/<id>');
      expect(restRequests('metrics')).toHaveLength(0);
    },
  );

  it('prints the API message without tokens or control characters', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'GET /v1/entities/a', {
      status: 403,
      body: { code: 7, message: 'Denied\n\u001b[31m Bearer secret', details: [{ secret: 'x' }] },
    });

    // Act
    await sut(['data', 'entities', 'get', '--name', 'entities/a']);

    // Assert
    expect(output.stderr).toContain('Denied');
    expect(output.stderr).not.toContain('secret');
    expect(output.stderr).not.toContain('\u001b');
  });
});

describe('data auth', () => {
  it.each(['none', 'expired'] as const)(
    'fails with %s credentials before sending',
    async (auth) => {
      using _auth = prepareAuthTokens(auth);
      using output = captureOutput();

      await sut(['data', 'entities', 'list']);

      expect(output.stderr).toMatch(/Not logged in|Token expired/u);
      expect(restRequests('metrics')).toHaveLength(0);
    },
  );

  it('sends the --profile token to its region', async () => {
    // Arrange
    using config = createConfigDir();
    using _output = captureOutput();
    const token = buildTestJwt({ 'https://confidence.dev/region': 'US' });
    const profileDir = join(config.path, 'profiles', 'us');
    mkdirSync(profileDir, { recursive: true });
    writeJsonFile(profileDir, 'credentials.json', { accessToken: token });

    // Act
    await sut(['data', 'entities', 'list', '--profile', 'us']);

    // Assert
    expect(restRequests('metrics')).toEqual([
      expect.objectContaining({ region: 'US', authorization: `Bearer ${token}` }),
    ]);
  });
});

describe('data --dry-run', () => {
  it('prints the request and how the CLI runs it', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await sut(['data', 'entities', 'list', '--page-size', '5', '--all', '--dry-run']);

    expect(JSON.parse(output.stdout)).toEqual({
      request: { method: 'GET', path: '/v1/entities', params: { pageSize: '5' } },
      local: { all: true },
    });
  });

  it('sends nothing, without needing a login', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await sut(['data', 'entities', 'list', '--dry-run']);

    expect(JSON.parse(output.stdout).request.path).toBe('/v1/entities');
    expect(restRequests('metrics')).toHaveLength(0);
  });
});

describe('data table output', () => {
  it('prints a list as one row per resource', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'GET /v1/factTables', {
      body: {
        factTables: [
          { name: 'factTables/a', displayName: 'Checkouts', state: 'ACTIVE', sql: 'x' },
          { name: 'factTables/b', displayName: 'Signups', state: 'FAILED', sql: 'y' },
        ],
      },
    });

    // Act
    await sut(['data', 'fact-tables', 'list', '--output', 'table']);

    // Assert
    const rows = output.stdout.split('\n').filter((line) => line.includes('factTables/'));
    expect(rows).toHaveLength(2);
    expect(output.stdout).not.toContain('sql');
  });

  it('shows how to fetch the next page', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'GET /v1/entities', {
      body: { entities: [{ name: 'entities/a' }], nextPageToken: 'p2' },
    });

    // Act
    await sut(['data', 'entities', 'list', '--output', 'table']);

    // Assert
    expect(output.stdout).toContain('--page-token p2');
  });

  it('keeps nested, truncated and multiline values on one table row per field', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'GET /v1/factTables/a', {
      body: {
        name: 'factTables/a',
        entities: [{ column: { name: 'user_id' }, entity: 'entities/user' }],
        schema: { columns: Array.from({ length: 101 }, (_, id) => ({ id })) },
        sql: 'SELECT *\r\nFROM users',
      },
    });

    // Act
    await sut(['data', 'fact-tables', 'get', '--name', 'factTables/a', '--output', 'table']);

    // Assert
    const rows = output.stdout.trimEnd().split('\n').slice(2);
    expect(rows).toHaveLength(4);
    expect(rows[1]).toMatch(/user_id.*entities\/user/);
    expect(rows[2]).toContain('columns');
    expect(rows[3]).toContain('SELECT *\\nFROM users');
  });

  it('keeps arrays of plain values in their short form', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'GET /v1/entities/a', {
      body: { name: 'entities/a', tags: ['x', 'y'] },
    });

    // Act
    await sut(['data', 'entities', 'get', '--name', 'entities/a', '--output', 'table']);

    // Assert
    expect(output.stdout).toContain('x,y');
  });
});
