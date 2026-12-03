import { isRecord } from '@spotify-confidence/core';
import {
  runRestOperation,
  getOperation,
  listOperation,
  listOptions,
  pickKeys,
  resourceName,
  type Projection,
  type ResourceType,
} from '@network/rest/index.js';
import { WAREHOUSE_CONFIGS } from './config.js';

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

export const withoutSecrets: Projection = (warehouse) =>
  warehouse.config === undefined
    ? warehouse
    : { ...warehouse, config: publicConfig(warehouse.config) };

export async function listWarehousesCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => listOperation(WAREHOUSES, listOptions(argv), withoutSecrets));
}

export async function getWarehouseCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () =>
    getOperation(WAREHOUSES, resourceName(argv, WAREHOUSES), withoutSecrets),
  );
}
