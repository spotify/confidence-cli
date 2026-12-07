import {
  ensureJsonString,
  requireRecord,
  validateJsonString,
  WAREHOUSE_TYPES,
  type WarehouseType,
} from '@spotify-confidence/core';
import { requireKeys } from '@utils/index.js';
import { resolveInput } from '@input/index.js';

export function validateWarehouseType(value: string): WarehouseType {
  if (!(WAREHOUSE_TYPES as readonly string[]).includes(value)) {
    throw new Error(
      `Unknown warehouse type "${value}". Valid types: ${WAREHOUSE_TYPES.join(', ')}`,
    );
  }

  return value as WarehouseType;
}

export type WarehouseConfig = { warehouseType: WarehouseType; config: Record<string, unknown> };

/** Reads and validates `--warehouse-type` and `--config-json` (or their `--from-file` values). */
export function resolveWarehouseConfig(argv: Record<string, unknown>): WarehouseConfig {
  const params = resolveInput<{ 'warehouse-type': string; 'config-json': string }>(argv, [
    'warehouse-type',
    'config-json',
  ]);
  requireKeys(params, ['warehouse-type', 'config-json']);
  const json = validateJsonString(ensureJsonString(params['config-json']));

  return {
    warehouseType: validateWarehouseType(params['warehouse-type']),
    config: requireRecord(JSON.parse(json) as unknown, '--config-json'),
  };
}
