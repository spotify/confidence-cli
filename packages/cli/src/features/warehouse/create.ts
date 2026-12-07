import type { WarehouseType } from '@spotify-confidence/core';
import { runRestOperation, type RestOperation } from '@network/rest/index.js';
import { requireKeys } from '@utils/index.js';
import { resolveInput } from '@input/index.js';
import {
  createAssignmentTableOperation,
  createCryptoKeyOperation,
  createEventConnectionOperation,
  createFlagAppliedConnectionOperation,
  createWarehouseOperation,
} from './api.js';
import { resolveWarehouseConfig } from './utils.js';

function fromConfig(
  operation: (warehouseType: WarehouseType, config: Record<string, unknown>) => RestOperation,
) {
  return async function create(argv: Record<string, unknown>): Promise<void> {
    await runRestOperation(argv, () => {
      const { warehouseType, config } = resolveWarehouseConfig(argv);
      return operation(warehouseType, config);
    });
  };
}

export const createWarehouseCmd = fromConfig(createWarehouseOperation);
export const createFlagAppliedConnectionCmd = fromConfig(createFlagAppliedConnectionOperation);
export const createEventConnectionCmd = fromConfig(createEventConnectionOperation);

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
    return createAssignmentTableOperation({
      displayName: params['display-name'],
      sql: params.sql,
      entityColumn: params['entity-column'],
      timestampColumn: params['timestamp-column'],
      exposureKeyColumn: params['exposure-key-column'],
      variantKeyColumn: params['variant-key-column'],
    });
  });
}

export async function createCryptoKeyCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const params = resolveInput<{ 'crypto-key-id': string }>(argv, ['crypto-key-id']);
    requireKeys(params, ['crypto-key-id']);
    return createCryptoKeyOperation(params['crypto-key-id']);
  });
}
