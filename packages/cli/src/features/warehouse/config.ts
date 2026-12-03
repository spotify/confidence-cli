import type { WarehouseType } from '@spotify-confidence/core';
import { allowOnly } from '@network/rest/index.js';

// A leaf names the --config-json field copied to that position; 'required' fields must be set.
type Shape = { readonly [key: string]: true | 'required' | Shape };

export type ConfigTarget = 'validate' | 'warehouse' | 'flagApplied' | 'event';

const F = true as const;

/**
 * DataWarehouseConfig fields (confidence.metrics.v1) per warehouse type: `input` fields are set on
 * create and shown on read, `output` fields are only shown, and `secret` fields are only set.
 */
type FieldUse = 'input' | 'output' | 'secret';

export const WAREHOUSE_CONFIGS: Record<
  WarehouseType,
  { key: string; fields: Record<string, FieldUse> }
> = {
  bigquery: {
    key: 'bigQueryConfig',
    fields: {
      gcpProjectId: 'input',
      dataset: 'input',
      serviceAccount: 'input',
      bigQueryLocation: 'output',
      processingProjectId: 'output',
      interactiveProjectId: 'output',
      exportJobsServiceAccount: 'output',
      readOnlyServiceAccount: 'output',
      customSqlMaximumBytesBilled: 'output',
    },
  },
  snowflake: {
    key: 'snowflakeConfig',
    fields: {
      account: 'input',
      user: 'input',
      authenticationKey: 'input',
      role: 'input',
      warehouse: 'input',
      exposureDatabase: 'input',
      exposureSchema: 'input',
    },
  },
  databricks: {
    key: 'dataBricksConfig',
    fields: {
      host: 'input',
      warehouseId: 'input',
      clientId: 'input',
      clientSecret: 'secret',
      exposureSchema: 'input',
      resultsSchema: 'output',
    },
  },
  redshift: {
    key: 'redshiftConfig',
    fields: {
      exposureSchema: 'input',
      roleArn: 'input',
      cluster: 'input',
      database: 'input',
      region: 'output',
      dataApiEndpoint: 'output',
    },
  },
};

function warehouseShape(type: WarehouseType): Shape {
  const { key, fields } = WAREHOUSE_CONFIGS[type];
  const settable = Object.keys(fields).filter((field) => fields[field] !== 'output');
  return { [key]: Object.fromEntries(settable.map((field) => [field, F])) };
}

const WAREHOUSE_SHAPES = Object.fromEntries(
  Object.keys(WAREHOUSE_CONFIGS).map((type) => [type, warehouseShape(type as WarehouseType)]),
) as Record<WarehouseType, Shape>;

// ValidateDataWarehouseConfigRequest has no Databricks config.
const { databricks: _notValidatable, ...VALIDATE_SHAPES } = WAREHOUSE_SHAPES;

const BIGQUERY_CONNECTION = { serviceAccount: F, project: F, dataset: F };
const SNOWFLAKE_CONNECTION = {
  authenticationKey: F,
  account: F,
  user: F,
  database: F,
  schema: F,
  role: F,
};
const DATABRICKS_CONNECTION = {
  connectionConfig: { warehouseId: F, host: F, clientId: F, clientSecret: F },
  schema: F,
};
const REDSHIFT_CONNECTION = { cluster: F, roleArn: F, database: F, schema: F };

// Request shapes from confidence.metrics.v1 and confidence.connectors.v1.
const SHAPES: Record<ConfigTarget, Partial<Record<WarehouseType, Shape>>> = {
  validate: VALIDATE_SHAPES,
  warehouse: WAREHOUSE_SHAPES,
  flagApplied: {
    bigquery: { bigQuery: { bigQueryConfig: BIGQUERY_CONNECTION, table: F } },
    snowflake: { snowflake: { snowflakeConfig: SNOWFLAKE_CONNECTION, table: F } },
    databricks: { databricks: { databricksConfig: DATABRICKS_CONNECTION, table: F } },
    redshift: { redshift: { redshiftConfig: REDSHIFT_CONNECTION, table: F } },
  },
  event: {
    bigquery: { bigQuery: { bigQueryConfig: BIGQUERY_CONNECTION, tablePrefix: F } },
    snowflake: {
      snowflake: {
        snowflakeConfig: SNOWFLAKE_CONNECTION,
        loadJob: { warehouse: 'required' },
        tablePrefix: F,
      },
    },
    databricks: { databricks: { databricksConfig: DATABRICKS_CONNECTION } },
    redshift: { redshift: { redshiftConfig: REDSHIFT_CONNECTION, tablePrefix: F } },
  },
};

function camelCase(key: string): string {
  return key.replace(/_([a-z])/gu, (_, letter: string) => letter.toUpperCase());
}

function leaves(shape: Shape): string[] {
  return Object.entries(shape).flatMap(([key, value]) =>
    typeof value === 'object' ? leaves(value) : [key],
  );
}

function fill(shape: Shape, input: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(shape)) {
    if (typeof value === 'object') {
      result[key] = fill(value, input);
    } else if (input[key] !== undefined) {
      result[key] = input[key];
    } else if (value === 'required') {
      throw new Error(`--config-json needs "${key}".`);
    }
  }
  return result;
}

/** Builds the request body for `target` from `--config-json`, whose keys may be camelCase or snake_case. */
export function buildConfig(
  target: ConfigTarget,
  warehouseType: WarehouseType,
  config: Record<string, unknown>,
): Record<string, unknown> {
  const shape = SHAPES[target][warehouseType];
  if (shape === undefined) {
    throw new Error(`This command does not support ${warehouseType} warehouses.`);
  }
  const input = Object.fromEntries(
    Object.entries(config).map(([key, value]) => [camelCase(key), value]),
  );
  allowOnly(input, leaves(shape), `--config-json for ${warehouseType}`);
  return fill(shape, input);
}
