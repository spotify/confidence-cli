import { describe, it, expect } from 'bun:test';
import { restFails, restRequests, restReturns } from '@spotify-confidence/testing';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { createProjectDir, writeJsonFile } from '@spotify-confidence/testing/scaffold';
import { captureOutput } from '../helpers/capture.js';
import { itRequiresLogin } from '../helpers/requires-login.js';
import { runCli as sut } from '../helpers/run-command.js';

function withConfig(command: string[], type: string, config: unknown): string[] {
  return [
    'warehouse',
    ...command,
    '--warehouse-type',
    type,
    '--config-json',
    JSON.stringify(config),
  ];
}

const ASSIGNMENT_TABLE_ARGS = [
  'warehouse',
  'assignment-table',
  'create',
  '--display-name',
  'Assignments',
  '--sql',
  'SELECT 1',
  '--entity-column',
  'user_id',
  '--timestamp-column',
  'ts',
  '--exposure-key-column',
  'flag',
  '--variant-key-column',
  'variant',
];

describe('warehouse validate', () => {
  it('shows each check and passes when all succeed', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'POST /v1/dataWarehouseConfig:validate', {
      body: {
        successful: true,
        validation: [{ key: 'CONNECTION', description: 'Can connect', success: true }],
      },
    });

    // Act
    await sut([
      ...withConfig(['validate'], 'bigquery', { gcpProjectId: 'p' }),
      '--output',
      'table',
    ]);

    // Assert
    expect(output.stdout).toContain('Validation passed');
    expect(output.stdout).toMatch(/PASS.*CONNECTION/u);
  });

  it('exits nonzero when a check fails', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'POST /v1/dataWarehouseConfig:validate', {
      body: {
        successful: false,
        validation: [{ key: 'PERMISSIONS', success: false, error: 'Missing bigquery.jobs.create' }],
      },
    });

    // Act
    await sut([
      ...withConfig(['validate'], 'bigquery', { gcpProjectId: 'p' }),
      '--output',
      'table',
    ]);

    // Assert
    expect(output.stdout).toContain('Missing bigquery.jobs.create');
    expect(process.exitCode).toBe(1);
  });

  it('sends the config under the warehouse type, accepting snake_case keys', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();

    await sut(withConfig(['validate'], 'snowflake', { account: 'a', exposure_schema: 's' }));

    expect(restRequests('metrics')[0].body).toEqual({
      snowflakeConfig: { account: 'a', exposureSchema: 's' },
    });
  });

  it('rejects databricks before sending', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await sut(withConfig(['validate'], 'databricks', { host: 'h' }));

    expect(output.stderr).toContain('does not support databricks');
    expect(restRequests('metrics')).toHaveLength(0);
  });
});

describe('warehouse create', () => {
  it('sends the config and prints the warehouse without secrets', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'POST /v1/dataWarehouses', {
      body: {
        name: 'dataWarehouses/dw1',
        config: { dataBricksConfig: { host: 'h', clientSecret: 'shh' } },
      },
    });

    // Act
    await sut([
      ...withConfig(['create'], 'databricks', { host: 'h', client_secret: 'shh' }),
      '--json',
    ]);

    // Assert
    expect(restRequests('metrics')[0].body).toEqual({
      config: { dataBricksConfig: { host: 'h', clientSecret: 'shh' } },
    });
    expect(JSON.parse(output.stdout).data).toEqual({
      name: 'dataWarehouses/dw1',
      config: { dataBricksConfig: { host: 'h' } },
    });
  });

  it('reads the config from --from-file', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    using project = createProjectDir('empty');
    const file = writeJsonFile(project.path, 'params.json', {
      'warehouse-type': 'bigquery',
      'config-json': { gcpProjectId: 'p', dataset: 'd' },
    });

    // Act
    await sut(['warehouse', 'create', '--from-file', file, '--dry-run']);

    // Assert
    expect(JSON.parse(output.stdout).request.body).toEqual({
      config: { bigQueryConfig: { gcpProjectId: 'p', dataset: 'd' } },
    });
  });

  it('rejects config keys the warehouse type does not have', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await sut(withConfig(['create'], 'bigquery', { gcpProjectId: 'p', table: 't' }));

    expect(output.stderr).toContain('remove table');
    expect(restRequests('metrics')).toHaveLength(0);
  });

  it('reports an unknown outcome on a server error, without retrying', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'POST /v1/dataWarehouses', { status: 503, body: { message: 'Down' } });

    // Act
    await sut(withConfig(['create'], 'bigquery', { gcpProjectId: 'p' }));

    // Assert
    expect(restRequests('metrics')).toHaveLength(1);
    expect(output.stderr).toContain('"confidence warehouse list"');
  });
});

describe('warehouse connector create-flag-applied', () => {
  it.each([
    {
      type: 'bigquery',
      config: { serviceAccount: 'sa', project: 'p', dataset: 'd', table: 't' },
      body: {
        bigQuery: {
          bigQueryConfig: { serviceAccount: 'sa', project: 'p', dataset: 'd' },
          table: 't',
        },
      },
    },
    {
      type: 'databricks',
      config: { host: 'h', warehouse_id: 'w', schema: 's', table: 't' },
      body: {
        databricks: {
          databricksConfig: { connectionConfig: { host: 'h', warehouseId: 'w' }, schema: 's' },
          table: 't',
        },
      },
    },
  ])('nests the $type config into the connection', async ({ type, config, body }) => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('connectors', 'POST /v1/flagAppliedConnections', {
      body: { name: 'flagAppliedConnections/c1' },
    });

    // Act
    await sut(withConfig(['connector', 'create-flag-applied'], type, config));

    // Assert
    expect(restRequests('connectors')[0].body).toEqual(body);
  });

  it('reports an unknown outcome when the connection drops', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restFails('connectors', 'POST /v1/flagAppliedConnections');

    await sut(withConfig(['connector', 'create-flag-applied'], 'redshift', { cluster: 'c' }));

    expect(output.stderr).toContain('outcome is unknown');
  });
});

describe('warehouse connector create-event', () => {
  it('puts the Snowflake warehouse on the load job', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('connectors', 'POST /v1/eventConnections', {
      body: { name: 'eventConnections/e1' },
    });

    // Act
    await sut(
      withConfig(['connector', 'create-event'], 'snowflake', {
        account: 'a',
        warehouse: 'COMPUTE_WH',
        tablePrefix: 'ev_',
      }),
    );

    // Assert
    expect(restRequests('connectors')[0].body).toEqual({
      snowflake: {
        snowflakeConfig: { account: 'a' },
        loadJob: { warehouse: 'COMPUTE_WH' },
        tablePrefix: 'ev_',
      },
    });
  });

  it('requires a warehouse for Snowflake', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await sut(withConfig(['connector', 'create-event'], 'snowflake', { account: 'a' }));

    expect(output.stderr).toContain('--config-json needs "warehouse"');
    expect(restRequests('connectors')).toHaveLength(0);
  });
});

describe('warehouse assignment-table create', () => {
  it('sends each column as a column reference', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('metrics', 'POST /v1/assignmentTables', {
      body: { name: 'assignmentTables/a1', state: 'ACTIVE' },
    });

    // Act
    await sut([...ASSIGNMENT_TABLE_ARGS, '--json']);

    // Assert
    expect(restRequests('metrics')[0].body).toEqual({
      displayName: 'Assignments',
      sql: 'SELECT 1',
      entityColumn: { name: 'user_id' },
      timestampColumn: { name: 'ts' },
      exposureKeyColumn: { name: 'flag' },
      variantKeyColumn: { name: 'variant' },
    });
    expect(JSON.parse(output.stdout).data.name).toBe('assignmentTables/a1');
  });

  it('fails when a column is missing', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await sut(ASSIGNMENT_TABLE_ARGS.slice(0, -2));

    expect(output.stderr).toContain('variant-key-column');
    expect(restRequests('metrics')).toHaveLength(0);
  });
});

describe('warehouse crypto-key create', () => {
  it('creates a Snowflake key with the chosen ID and prints its public key', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('iam', 'POST /v1/cryptoKeys', {
      body: { name: 'cryptoKeys/sf', kind: 'SNOWFLAKE', publicKey: 'MIIB' },
    });

    // Act
    await sut(['warehouse', 'crypto-key', 'create', '--crypto-key-id', 'sf', '--json']);

    // Assert
    expect(restRequests('iam')[0]).toMatchObject({
      params: { cryptoKeyId: 'sf' },
      body: { kind: 'SNOWFLAKE' },
    });
    expect(JSON.parse(output.stdout).data.publicKey).toBe('MIIB');
  });

  it('prints the request in dry-run mode without sending', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await sut(['warehouse', 'crypto-key', 'create', '--crypto-key-id', 'sf', '--dry-run']);

    expect(JSON.parse(output.stdout).request.path).toBe('/v1/cryptoKeys');
    expect(restRequests('iam')).toHaveLength(0);
  });
});

describe('authentication', () => {
  itRequiresLogin(sut, [
    withConfig(['validate'], 'bigquery', {}),
    withConfig(['create'], 'bigquery', {}),
    withConfig(['connector', 'create-event'], 'bigquery', {}),
    ASSIGNMENT_TABLE_ARGS,
  ]);
});
