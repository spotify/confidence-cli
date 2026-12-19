import { describe, it, expect } from 'bun:test';
import { restFails, restRequests, restReturns } from '@spotify-confidence/testing';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { createProjectDir, writeJsonFile } from '@spotify-confidence/testing/scaffold';
import { captureOutput } from '../helpers/capture.js';
import { runCli as sut } from '../helpers/run-command.js';

function inputFile(dir: string, contents: unknown): string {
  return writeJsonFile(dir, 'input.json', contents);
}

describe.each([
  { args: ['data', 'fact-tables'], collection: 'factTables', idParam: 'factTableId' },
  {
    args: ['data', 'dimension-tables'],
    collection: 'dimensionTables',
    idParam: 'dimensionTableId',
  },
])('$args create', ({ args, collection, idParam }) => {
  it('sends the file as the body once, with the chosen ID', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    using project = createProjectDir('empty');
    const file = inputFile(project.path, { displayName: 'Purchases' });
    restReturns('metrics', `POST /v1/${collection}`, { body: { name: `${collection}/p` } });

    // Act
    await sut([...args, 'create', '--from-file', file, '--id', 'p']);

    // Assert
    expect(restRequests('metrics')).toEqual([
      expect.objectContaining({ body: { displayName: 'Purchases' }, params: { [idParam]: 'p' } }),
    ]);
  });

  it('prints the created resource', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    using project = createProjectDir('empty');
    const file = inputFile(project.path, {});
    restReturns('metrics', `POST /v1/${collection}`, {
      body: { name: `${collection}/p`, state: 'PENDING' },
    });

    // Act
    await sut([...args, 'create', '--from-file', file, '--id', 'p', '--json']);

    // Assert
    expect(JSON.parse(output.stdout).data.state).toBe('PENDING');
  });

  it('reports an unknown outcome on a server error, without retrying', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    using project = createProjectDir('empty');
    const file = inputFile(project.path, {});
    restReturns('metrics', `POST /v1/${collection}`, {
      status: 500,
      body: { message: 'Internal' },
    });

    // Act
    await sut([...args, 'create', '--from-file', file, '--id', 'p']);

    // Assert
    expect(restRequests('metrics')).toHaveLength(1);
    expect(output.stderr).toContain('outcome is unknown');
  });

  it('passes a validation error from the service straight through', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    using project = createProjectDir('empty');
    const file = inputFile(project.path, {});
    restReturns('metrics', `POST /v1/${collection}`, {
      status: 400,
      body: { message: 'sql is required' },
    });

    // Act
    await sut([...args, 'create', '--from-file', file]);

    // Assert
    expect(output.stderr).toContain('sql is required');
    expect(output.stderr).not.toContain('unknown');
  });

  it('refuses to skip the service SQL check', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    using project = createProjectDir('empty');

    const file = inputFile(project.path, { skipSqlPreview: true });
    await sut([...args, 'create', '--from-file', file, '--dry-run']);

    expect(output.stderr).toContain('skipSqlPreview');
  });

  it('accepts a body copied from get, which carries skipSqlPreview: false', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    using project = createProjectDir('empty');

    const file = inputFile(project.path, { displayName: 'Copied', skipSqlPreview: false });
    await sut([...args, 'create', '--from-file', file, '--dry-run']);

    expect(JSON.parse(output.stdout).request.body).toEqual({
      displayName: 'Copied',
      skipSqlPreview: false,
    });
  });
});

describe('data create input', () => {
  it.each([['text'], [[]]])('rejects a file that is not a JSON object: %j', async (contents) => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    using project = createProjectDir('empty');

    const file = inputFile(project.path, contents);
    await sut(['data', 'fact-tables', 'create', '--from-file', file, '--dry-run']);

    expect(output.stderr).toContain('must be an object');
  });

  it.each(['a/b', '../x', 'has space'])('rejects the id %j before sending', async (id) => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    using project = createProjectDir('empty');

    const file = inputFile(project.path, {});
    await sut(['data', 'fact-tables', 'create', '--from-file', file, '--id', id]);

    expect(restRequests('metrics')).toHaveLength(0);
  });
});

describe('data create hints', () => {
  it.each([
    { args: ['data', 'fact-tables'], collection: 'factTables', id: ['--id', 'p'] },
    { args: ['data', 'dimension-tables'], collection: 'dimensionTables', id: [] },
  ])(
    'points an unknown $args create at a command that exists',
    async ({ args, collection, id }) => {
      // Arrange
      using _auth = prepareAuthTokens('valid');
      using project = createProjectDir('empty');
      const file = inputFile(project.path, {});
      restFails('metrics', `POST /v1/${collection}`);
      let hint: string[];
      {
        using output = captureOutput();
        await sut([...args, 'create', '--from-file', file, ...id]);
        hint = /"confidence ([^"]+)"/u.exec(output.stderr)![1].split(' ');
      }
      using output = captureOutput();

      // Act
      await sut([...hint, '--dry-run']);

      // Assert
      expect(JSON.parse(output.stdout).request.method).toBe('GET');
    },
  );
});

describe('data sql preview', () => {
  it('starts a preview and returns the job immediately', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    using project = createProjectDir('empty');
    const file = inputFile(project.path, { query: 'SELECT 1' });
    restReturns('metrics', 'POST /v1/sqlQuery:preview', { body: { job: 'sqlJobs/j' } });

    // Act
    await sut(['data', 'sql', 'preview', '--from-file', file, '--json']);

    // Assert
    expect(JSON.parse(output.stdout)).toEqual({ data: { job: 'sqlJobs/j' } });
  });

  it('sends only the query', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    using project = createProjectDir('empty');
    const file = inputFile(project.path, { query: 'SELECT 1' });
    restReturns('metrics', 'POST /v1/sqlQuery:preview', { body: { job: 'sqlJobs/j' } });

    // Act
    await sut(['data', 'sql', 'preview', '--from-file', file]);

    // Assert
    expect(restRequests('metrics')[0].body).toEqual({ query: 'SELECT 1' });
  });

  it('rejects input with anything besides the query', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    using project = createProjectDir('empty');

    const file = inputFile(project.path, { query: 'SELECT 1', limit: 5 });
    await sut(['data', 'sql', 'preview', '--from-file', file, '--dry-run']);

    expect(output.stderr).toContain('accepts only query');
  });

  it.each(['0', '-1', '3601'])('rejects --timeout %s before sending', async (timeout) => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    using project = createProjectDir('empty');

    const file = inputFile(project.path, { query: 'SELECT 1' });
    await sut(['data', 'sql', 'preview', '--from-file', file, '--timeout', timeout]);

    expect(output.stderr).toContain('--timeout');
    expect(restRequests('metrics')).toHaveLength(0);
  });
});

describe('data sql preview --wait', () => {
  it('keeps polling through unset, unknown and running states until the job completes', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    using project = createProjectDir('empty');
    const file = inputFile(project.path, { query: 'SELECT 1' });
    const states = [undefined, 'NEW_STATE', 'RUNNING', 2];
    restReturns('metrics', 'POST /v1/sqlQuery:preview', { body: { job: 'sqlJobs/j' } });
    restReturns('metrics', 'GET /v1/sqlJobs/j', () => ({
      body: { name: 'sqlJobs/j', state: states.shift() },
    }));

    // Act
    await sut(['data', 'sql', 'preview', '--from-file', file, '--wait', '--json']);

    // Assert
    expect(JSON.parse(output.stdout).data).toEqual({ name: 'sqlJobs/j', state: 'COMPLETED' });
  });

  it('fails when the job fails, pointing at sql status', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    using project = createProjectDir('empty');
    const file = inputFile(project.path, { query: 'SELECT 1' });
    restReturns('metrics', 'POST /v1/sqlQuery:preview', { body: { job: 'sqlJobs/j' } });
    restReturns('metrics', 'GET /v1/sqlJobs/j', { body: { name: 'sqlJobs/j', state: 'FAILED' } });

    // Act
    await sut(['data', 'sql', 'preview', '--from-file', file, '--wait']);

    // Assert
    expect(output.stderr).toContain('ended in state FAILED');
    expect(output.stderr).toContain('"confidence data sql status --name sqlJobs/j"');
  });

  it('times out without cancelling the job', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    using project = createProjectDir('empty');
    const file = inputFile(project.path, { query: 'SELECT 1' });
    restReturns('metrics', 'POST /v1/sqlQuery:preview', { body: { job: 'sqlJobs/j' } });
    restReturns('metrics', 'GET /v1/sqlJobs/j', { body: { name: 'sqlJobs/j', state: 'RUNNING' } });

    // Act
    await sut(['data', 'sql', 'preview', '--from-file', file, '--wait', '--timeout', '0.2']);

    // Assert
    expect(output.stderr).toContain('timed out');
    expect(output.stderr).toContain('not cancelled');
  });

  it('does not poll a job name the server should never return', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    using project = createProjectDir('empty');
    const file = inputFile(project.path, { query: 'SELECT 1' });
    restReturns('metrics', 'POST /v1/sqlQuery:preview', { body: { job: 'factTables/x' } });

    // Act
    await sut(['data', 'sql', 'preview', '--from-file', file, '--wait']);

    // Assert
    expect(restRequests('metrics')).toHaveLength(1);
  });
});

describe('data sql status', () => {
  it('names a numeric job state', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'GET /v1/sqlJobs/j', { body: { name: 'sqlJobs/j', state: 7 } });

    await sut(['data', 'sql', 'status', '--name', 'sqlJobs/j', '--json']);

    expect(JSON.parse(output.stdout).data.state).toBe('THROTTLED');
  });

  it('shows a state the CLI does not know yet', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'GET /v1/sqlJobs/j', {
      body: { name: 'sqlJobs/j', state: 'NEW_STATE' },
    });

    await sut(['data', 'sql', 'status', '--name', 'sqlJobs/j', '--json']);

    expect(JSON.parse(output.stdout).data.state).toBe('NEW_STATE');
  });
});

describe('data sql schema', () => {
  it('shows the result schema without sample rows', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'GET /v1/sqlJobs/j', {
      body: {
        name: 'sqlJobs/j',
        state: 'COMPLETED',
        successfulQueryResult: {
          schema: [{ name: 'email', type: 'COLUMN_TYPE_STRING', annotation: 'x' }],
          rows: [{ values: ['person@example.com'] }],
        },
      },
    });

    // Act
    await sut(['data', 'sql', 'schema', '--name', 'sqlJobs/j', '--json']);

    // Assert
    expect(JSON.parse(output.stdout).data).toEqual({
      name: 'sqlJobs/j',
      state: 'COMPLETED',
      schema: [{ name: 'email', type: 'COLUMN_TYPE_STRING' }],
      issues: [],
      tableIssues: [],
    });
  });

  it.each([
    {
      result: { state: 'PENDING', pendingQueryResult: {} },
      expected: { state: 'PENDING', schema: null },
    },
    { result: { state: 'RUNNING' }, expected: { state: 'RUNNING', schema: null } },
    {
      result: { state: 3, failedQueryResult: { error: 'bad sql', rows: ['x'] } },
      expected: { state: 'FAILED', schema: null, failedQueryResult: { error: 'bad sql' } },
    },
  ])('reports $expected.state jobs without a schema', async ({ result, expected }) => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'GET /v1/sqlJobs/j', { body: { name: 'sqlJobs/j', ...result } });

    // Act
    await sut(['data', 'sql', 'schema', '--name', 'sqlJobs/j', '--json']);

    // Assert
    expect(JSON.parse(output.stdout).data).toEqual({ name: 'sqlJobs/j', ...expected });
  });
});

describe('warehouse secrets', () => {
  it('get prints only public config fields', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'GET /v1/dataWarehouses/w', {
      body: {
        name: 'dataWarehouses/w',
        config: {
          bigQueryConfig: { readOnlyServiceAccount: 'ro@x' },
          dataBricksConfig: { host: 'h', clientSecret: 'databricks-secret' },
          redshiftConfig: {
            cluster: 'c',
            credentialsSettings: { accessKeyId: 'id', secretAccessKey: 'aws-secret' },
          },
        },
      },
    });

    // Act
    await sut(['warehouse', 'get', '--name', 'dataWarehouses/w', '--json']);

    // Assert
    expect(JSON.parse(output.stdout).data.config).toEqual({
      bigQueryConfig: { readOnlyServiceAccount: 'ro@x' },
      dataBricksConfig: { host: 'h' },
      redshiftConfig: { cluster: 'c', credentialsSettings: { accessKeyId: 'id' } },
    });
  });

  it('list strips secrets from every warehouse', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'GET /v1/dataWarehouses', {
      body: {
        dataWarehouses: [
          { name: 'dataWarehouses/w', config: { dataBricksConfig: { clientSecret: 's1' } } },
        ],
      },
    });

    // Act
    await sut(['warehouse', 'list', '--json']);

    // Assert
    expect(output.stdout).not.toContain('s1');
  });
});
