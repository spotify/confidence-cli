import { isRecord } from '@spotify-confidence/core';
import {
  executeDataRequest,
  getOperation,
  listOperation,
  listOptions,
  pickKeys,
  resourceName,
  type Projection,
  type ResourceType,
} from '@features/data/index.js';

// Public DataWarehouseConfig fields from confidence/metrics/v1; INPUT_ONLY secrets are left out.
const PUBLIC_CONFIG_FIELDS: Record<string, readonly string[]> = {
  bigQueryConfig: [
    'gcpProjectId',
    'bigQueryLocation',
    'dataset',
    'serviceAccount',
    'processingProjectId',
    'interactiveProjectId',
    'exportJobsServiceAccount',
    'readOnlyServiceAccount',
    'customSqlMaximumBytesBilled',
  ],
  dataBricksConfig: ['host', 'warehouseId', 'clientId', 'exposureSchema', 'resultsSchema'],
  redshiftConfig: ['exposureSchema', 'region', 'roleArn', 'cluster', 'database', 'dataApiEndpoint'],
  snowflakeConfig: [
    'account',
    'user',
    'authenticationKey',
    'role',
    'warehouse',
    'exposureDatabase',
    'exposureSchema',
  ],
};

function pick(value: unknown, fields: readonly string[]): Record<string, unknown> {
  return isRecord(value) ? pickKeys(value, fields) : {};
}

function publicConfig(config: unknown): Record<string, unknown> {
  if (!isRecord(config)) return {};
  const result: Record<string, unknown> = {};
  for (const [kind, fields] of Object.entries(PUBLIC_CONFIG_FIELDS)) {
    if (config[kind] !== undefined) result[kind] = pick(config[kind], fields);
  }
  const redshift = config.redshiftConfig;
  if (isRecord(redshift) && isRecord(result.redshiftConfig)) {
    if (redshift.credentialsSettings !== undefined) {
      result.redshiftConfig.credentialsSettings = pick(redshift.credentialsSettings, [
        'accessKeyId',
      ]);
    }
    if (redshift.webIdentitySettings !== undefined) result.redshiftConfig.webIdentitySettings = {};
  }
  return result;
}

export const WAREHOUSES: ResourceType = { service: 'metrics', collection: 'dataWarehouses' };

const withoutSecrets: Projection = (warehouse) =>
  warehouse.config === undefined
    ? warehouse
    : { ...warehouse, config: publicConfig(warehouse.config) };

export async function listWarehousesCmd(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () =>
    listOperation(WAREHOUSES, listOptions(argv), withoutSecrets),
  );
}

export async function getWarehouseCmd(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () =>
    getOperation(WAREHOUSES, resourceName(argv, WAREHOUSES), withoutSecrets),
  );
}
