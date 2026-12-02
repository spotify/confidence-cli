import { mcpJson, mcpText, mcpToolCalls, mcpToolReturns } from '@spotify-confidence/testing';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { createProjectDir, writeJsonFile } from '@spotify-confidence/testing/scaffold';
import { captureOutput } from '../helpers/capture.js';
import { expectToolCall } from '../helpers/mcp-calls.js';
import { itRequiresLogin } from '../helpers/requires-login.js';
import { runCli as run } from '../helpers/run-command.js';

describe('warehouse validate', () => {
  it('shows validation results as table', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(
      mcpJson({
        successful: true,
        validation: [
          { key: 'CONNECTION', description: 'Can connect', success: true },
          { key: 'PERMISSIONS', description: 'Has permissions', success: true },
        ],
      }),
    );

    await run([
      'warehouse',
      'validate',
      '--warehouse-type',
      'bigquery',
      '--config-json',
      '{"gcpProjectId":"my-project"}',
      '--output',
      'table',
    ]);

    expect(output.stdout).toContain('Validation passed');
    expect(output.stdout).toContain('PASS');
    expect(output.stdout).toContain('CONNECTION');
  });

  it('reports failures with non-zero exit code', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(
      mcpJson({
        successful: false,
        validation: [
          {
            key: 'PERMISSIONS',
            description: 'Has permissions',
            success: false,
            error: 'Missing bigquery.jobs.create',
          },
        ],
      }),
    );

    await run([
      'warehouse',
      'validate',
      '--warehouse-type',
      'bigquery',
      '--config-json',
      '{"gcpProjectId":"my-project"}',
      '--output',
      'table',
    ]);

    expect(output.stdout).toContain('Validation failed');
    expect(output.stdout).toContain('FAIL');
    expect(process.exitCode).toBe(1);
  });

  it('outputs full response with --json', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(
      mcpJson({
        successful: true,
        validation: [{ key: 'CONNECTION', description: 'Can connect', success: true }],
      }),
    );

    await run([
      'warehouse',
      'validate',
      '--warehouse-type',
      'bigquery',
      '--config-json',
      '{"gcpProjectId":"my-project"}',
      '--json',
    ]);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.data.successful).toBe(true);
  });

  it('passes correct args to MCP tool', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    mcpToolReturns(mcpJson({ successful: true, validation: [] }));

    await run([
      'warehouse',
      'validate',
      '--warehouse-type',
      'snowflake',
      '--config-json',
      '{"account":"abc"}',
    ]);

    expectToolCall(
      'validateWarehouseConfig',
      expect.objectContaining({ warehouseType: 'snowflake', configJson: '{"account":"abc"}' }),
    );
  });
});

describe('warehouse create', () => {
  it('creates a warehouse and outputs result', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(mcpText('Created warehouse: dataWarehouses/abc123'));

    await run([
      'warehouse',
      'create',
      '--warehouse-type',
      'bigquery',
      '--config-json',
      '{"gcpProjectId":"my-project","dataset":"confidence"}',
    ]);

    expect(output.stdout).toContain('dataWarehouses/abc123');
  });

  it('passes correct args to MCP tool', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    mcpToolReturns(mcpText('Created'));

    const configJson = '{"gcpProjectId":"proj","dataset":"ds"}';
    await run([
      'warehouse',
      'create',
      '--warehouse-type',
      'databricks',
      '--config-json',
      configJson,
    ]);

    expectToolCall(
      'createWarehouse',
      expect.objectContaining({ warehouseType: 'databricks', configJson }),
    );
  });

  it('stringifies config-json object from --from-file', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    using project = createProjectDir('empty');
    mcpToolReturns(mcpText('Created'));

    const file = writeJsonFile(project.path, 'config.json', {
      warehouseType: 'bigquery',
      configJson: { gcpProjectId: 'my-project', dataset: 'confidence' },
    });

    await run(['warehouse', 'create', '--from-file', file]);

    expectToolCall(
      'createWarehouse',
      expect.objectContaining({
        warehouseType: 'bigquery',
        configJson: '{"gcpProjectId":"my-project","dataset":"confidence"}',
      }),
    );
  });
});

describe('warehouse connector create-flag-applied', () => {
  it('creates a flag applied connector', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(mcpText('Created flag applied connection'));

    await run([
      'warehouse',
      'connector',
      'create-flag-applied',
      '--warehouse-type',
      'bigquery',
      '--config-json',
      '{"table":"confidence_flag_applied"}',
    ]);

    expect(output.stdout).toContain('Created flag applied connection');
  });

  it('passes correct args to MCP tool', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    mcpToolReturns(mcpText('Created'));

    await run([
      'warehouse',
      'connector',
      'create-flag-applied',
      '--warehouse-type',
      'redshift',
      '--config-json',
      '{"cluster":"my-cluster"}',
    ]);

    expectToolCall(
      'createFlagAppliedConnection',
      expect.objectContaining({
        warehouseType: 'redshift',
        configJson: '{"cluster":"my-cluster"}',
      }),
    );
  });
});

describe('warehouse connector create-event', () => {
  it('creates an event connector', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(mcpText('Created event connection'));

    await run([
      'warehouse',
      'connector',
      'create-event',
      '--warehouse-type',
      'snowflake',
      '--config-json',
      '{"tablePrefix":"events_"}',
    ]);

    expect(output.stdout).toContain('Created event connection');
  });

  it('passes correct args to MCP tool', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    mcpToolReturns(mcpText('Created'));

    await run([
      'warehouse',
      'connector',
      'create-event',
      '--warehouse-type',
      'snowflake',
      '--config-json',
      '{"tablePrefix":"events_"}',
    ]);

    expectToolCall(
      'createEventConnection',
      expect.objectContaining({
        warehouseType: 'snowflake',
        configJson: '{"tablePrefix":"events_"}',
      }),
    );
  });
});

describe('warehouse assignment-table create', () => {
  it('creates an assignment table', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(mcpText('Created assignment table'));

    await run([
      'warehouse',
      'assignment-table',
      'create',
      '--display-name',
      'Flag Assignments',
      '--sql',
      'SELECT * FROM assignments',
      '--entity-column',
      'targeting_key',
      '--timestamp-column',
      'assignment_time',
      '--exposure-key-column',
      'rule',
      '--variant-key-column',
      'assignment_id',
    ]);

    expect(output.stdout).toContain('Created assignment table');
  });

  it('passes correct args to MCP tool', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    mcpToolReturns(mcpText('Created'));

    await run([
      'warehouse',
      'assignment-table',
      'create',
      '--display-name',
      'My Table',
      '--sql',
      'SELECT col FROM t',
      '--entity-column',
      'user_id',
      '--timestamp-column',
      'ts',
      '--exposure-key-column',
      'exp',
      '--variant-key-column',
      'var',
    ]);

    expectToolCall(
      'createAssignmentTable',
      expect.objectContaining({
        displayName: 'My Table',
        sql: 'SELECT col FROM t',
        entityColumn: 'user_id',
        timestampColumn: 'ts',
        exposureKeyColumn: 'exp',
        variantKeyColumn: 'var',
      }),
    );
  });
});

describe('warehouse crypto-key create', () => {
  it('creates a crypto key', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(mcpText('Created crypto key: cryptoKeys/snowflake-key'));

    await run(['warehouse', 'crypto-key', 'create', '--crypto-key-id', 'snowflake-key']);

    expect(output.stdout).toContain('cryptoKeys/snowflake-key');
  });

  it('passes correct args to MCP tool', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    mcpToolReturns(mcpText('Created'));

    await run(['warehouse', 'crypto-key', 'create', '--crypto-key-id', 'my-key']);

    expectToolCall('createCryptoKey', expect.objectContaining({ cryptoKeyId: 'my-key' }));
  });
});

describe('warehouse MCP error handling', () => {
  it('reports MCP errors to stderr', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns({
      isError: true,
      content: [{ type: 'text', text: 'Warehouse type not supported' }],
    });

    await run(['warehouse', 'create', '--warehouse-type', 'bigquery', '--config-json', '{}']);

    expect(output.stderr).toContain('Warehouse type not supported');
  });
});

describe('dry-run', () => {
  it('prints payload for warehouse create', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run([
      'warehouse',
      'create',
      '--warehouse-type',
      'bigquery',
      '--config-json',
      '{"gcpProjectId":"my-project"}',
      '--dry-run',
    ]);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.warehouseType).toBe('bigquery');
    expect(parsed.configJson).toContain('gcpProjectId');
    expect(mcpToolCalls()).toHaveLength(0);
  });

  it('prints payload for connector create-event', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run([
      'warehouse',
      'connector',
      'create-event',
      '--warehouse-type',
      'bigquery',
      '--config-json',
      '{}',
      '--dry-run',
    ]);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.warehouseType).toBe('bigquery');
    expect(mcpToolCalls()).toHaveLength(0);
  });

  it('prints payload for connector create-flag-applied', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run([
      'warehouse',
      'connector',
      'create-flag-applied',
      '--warehouse-type',
      'bigquery',
      '--config-json',
      '{}',
      '--dry-run',
    ]);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.warehouseType).toBe('bigquery');
    expect(mcpToolCalls()).toHaveLength(0);
  });

  it('prints payload for assignment-table create', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run([
      'warehouse',
      'assignment-table',
      'create',
      '--display-name',
      'test-table',
      '--sql',
      'SELECT *',
      '--entity-column',
      'user_id',
      '--timestamp-column',
      'ts',
      '--exposure-key-column',
      'exp',
      '--variant-key-column',
      'var',
      '--dry-run',
    ]);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.displayName).toBe('test-table');
    expect(parsed.sql).toBe('SELECT *');
    expect(parsed.entityColumn).toBe('user_id');
    expect(mcpToolCalls()).toHaveLength(0);
  });

  it('prints payload for crypto-key create', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['warehouse', 'crypto-key', 'create', '--crypto-key-id', 'key-123', '--dry-run']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.cryptoKeyId).toBe('key-123');
    expect(mcpToolCalls()).toHaveLength(0);
  });
});

describe('authentication', () => {
  itRequiresLogin(run, [
    ['warehouse', 'validate', '--warehouse-type', 'bigquery', '--config-json', '{}'],
    [
      'warehouse',
      'assignment-table',
      'create',
      '--display-name',
      'Test',
      '--sql',
      'SELECT 1',
      '--entity-column',
      'a',
      '--timestamp-column',
      'b',
      '--exposure-key-column',
      'c',
      '--variant-key-column',
      'd',
    ],
  ]);
});
