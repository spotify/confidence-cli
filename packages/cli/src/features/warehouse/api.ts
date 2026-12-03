import { isRecord, type WarehouseType } from '@spotify-confidence/core';
import {
  createOperation,
  getOperation,
  listOperation,
  pickKeys,
  type ListOptions,
  send,
  type Projection,
  type ResourceType,
  type RestCall,
  type RestOperation,
} from '@network/rest/index.js';
import { buildConfig, WAREHOUSE_CONFIGS } from './config.js';

// The CLI shows only fields it knows are public instead of trusting the API to leave out secrets.
const PUBLIC_CONFIG_FIELDS = Object.fromEntries(
  Object.values(WAREHOUSE_CONFIGS).map(({ key, fields }) => [
    key,
    Object.keys(fields).filter((field) => fields[field] !== 'secret'),
  ]),
);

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

export const WAREHOUSES: ResourceType = {
  service: 'metrics',
  collection: 'dataWarehouses',
  listCommand: 'warehouse list',
  getCommand: (name) => `warehouse get --name ${name}`,
};

const withoutSecrets: Projection = (warehouse) =>
  warehouse.config === undefined
    ? warehouse
    : { ...warehouse, config: publicConfig(warehouse.config) };

const FLAG_APPLIED_CONNECTIONS: ResourceType = {
  service: 'connectors',
  collection: 'flagAppliedConnections',
};
const EVENT_CONNECTIONS: ResourceType = { service: 'connectors', collection: 'eventConnections' };
const ASSIGNMENT_TABLES: ResourceType = { service: 'metrics', collection: 'assignmentTables' };
const CRYPTO_KEYS: ResourceType = {
  service: 'iam',
  collection: 'cryptoKeys',
  idParam: 'cryptoKeyId',
};

export function listWarehousesOperation(options: ListOptions): RestOperation {
  return listOperation(WAREHOUSES, options, withoutSecrets);
}

export function getWarehouseOperation(name: string): RestOperation {
  return getOperation(WAREHOUSES, name, withoutSecrets);
}

/** Checks a warehouse config without saving it; the response lists each check and whether it passed. */
export function validateConfigOperation(
  warehouseType: WarehouseType,
  config: Record<string, unknown>,
): RestOperation {
  const request: RestCall = {
    method: 'POST',
    path: '/v1/dataWarehouseConfig:validate',
    body: buildConfig('validate', warehouseType, config),
  };
  return { request, run: (token) => send(token, 'metrics', request) };
}

export function createWarehouseOperation(
  warehouseType: WarehouseType,
  config: Record<string, unknown>,
): RestOperation {
  return createOperation(
    WAREHOUSES,
    { config: buildConfig('warehouse', warehouseType, config) },
    { project: withoutSecrets },
  );
}

export function createFlagAppliedConnectionOperation(
  warehouseType: WarehouseType,
  config: Record<string, unknown>,
): RestOperation {
  return createOperation(
    FLAG_APPLIED_CONNECTIONS,
    buildConfig('flagApplied', warehouseType, config),
  );
}

export function createEventConnectionOperation(
  warehouseType: WarehouseType,
  config: Record<string, unknown>,
): RestOperation {
  return createOperation(EVENT_CONNECTIONS, buildConfig('event', warehouseType, config));
}

export function createAssignmentTableOperation(table: {
  displayName: string;
  sql: string;
  entityColumn: string;
  timestampColumn: string;
  exposureKeyColumn: string;
  variantKeyColumn: string;
}): RestOperation {
  return createOperation(ASSIGNMENT_TABLES, {
    displayName: table.displayName,
    sql: table.sql,
    entityColumn: { name: table.entityColumn },
    timestampColumn: { name: table.timestampColumn },
    exposureKeyColumn: { name: table.exposureKeyColumn },
    variantKeyColumn: { name: table.variantKeyColumn },
  });
}

/** Creates a Snowflake key pair and returns its public key. */
export function createCryptoKeyOperation(id: string): RestOperation {
  return createOperation(CRYPTO_KEYS, { kind: 'SNOWFLAKE' }, { id });
}
