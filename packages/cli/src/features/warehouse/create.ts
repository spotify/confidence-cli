import {
  createOperation,
  runRestOperation,
  type Projection,
  type ResourceType,
} from '@network/rest/index.js';
import { requireKeys } from '@utils/index.js';
import { resolveInput } from '@input/index.js';
import { buildConfig, type ConfigTarget } from './config.js';
import { WAREHOUSES, withoutSecrets } from './data-warehouses.js';
import { resolveWarehouseConfig } from './utils.js';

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

function createFromConfig(options: {
  type: ResourceType;
  target: ConfigTarget;
  wrap?: (config: Record<string, unknown>) => Record<string, unknown>;
  project?: Projection;
}) {
  const { type, target, wrap = (config) => config, project } = options;
  return async function create(argv: Record<string, unknown>): Promise<void> {
    await runRestOperation(argv, () => {
      const { warehouseType, config } = resolveWarehouseConfig(argv);
      return createOperation(type, wrap(buildConfig(target, warehouseType, config)), { project });
    });
  };
}

export const createWarehouseCmd = createFromConfig({
  type: WAREHOUSES,
  target: 'warehouse',
  wrap: (config) => ({ config }),
  project: withoutSecrets,
});
export const createFlagAppliedConnectionCmd = createFromConfig({
  type: FLAG_APPLIED_CONNECTIONS,
  target: 'flagApplied',
});
export const createEventConnectionCmd = createFromConfig({
  type: EVENT_CONNECTIONS,
  target: 'event',
});

type AssignmentTableParams = {
  'display-name': string;
  sql: string;
  'entity-column': string;
  'timestamp-column': string;
  'exposure-key-column': string;
  'variant-key-column': string;
};

const ASSIGNMENT_TABLE_KEYS: (keyof AssignmentTableParams)[] = [
  'display-name',
  'sql',
  'entity-column',
  'timestamp-column',
  'exposure-key-column',
  'variant-key-column',
];

export async function createAssignmentTableCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const params = resolveInput<AssignmentTableParams>(argv, ASSIGNMENT_TABLE_KEYS);
    requireKeys(params, ASSIGNMENT_TABLE_KEYS);
    return createOperation(ASSIGNMENT_TABLES, {
      displayName: params['display-name'],
      sql: params.sql,
      entityColumn: { name: params['entity-column'] },
      timestampColumn: { name: params['timestamp-column'] },
      exposureKeyColumn: { name: params['exposure-key-column'] },
      variantKeyColumn: { name: params['variant-key-column'] },
    });
  });
}

export async function createCryptoKeyCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const params = resolveInput<{ 'crypto-key-id': string }>(argv, ['crypto-key-id']);
    requireKeys(params, ['crypto-key-id']);
    return createOperation(CRYPTO_KEYS, { kind: 'SNOWFLAKE' }, { id: params['crypto-key-id'] });
  });
}
