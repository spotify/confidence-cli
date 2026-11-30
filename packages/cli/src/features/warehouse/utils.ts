import {
  ensureJsonString,
  validateJsonString,
  WAREHOUSE_TYPES,
  type WarehouseType,
} from '@spotify-confidence/core';
import { requireKeys } from '@utils/index.js';
import { resolveInput } from '@input/index.js';
import type { WarehouseTypeParams } from './types.js';

export function validateWarehouseType(value: string): WarehouseType {
  if (!(WAREHOUSE_TYPES as readonly string[]).includes(value)) {
    throw new Error(
      `Unknown warehouse type "${value}". Valid types: ${WAREHOUSE_TYPES.join(', ')}`,
    );
  }

  return value as WarehouseType;
}

/** Reads and validates `--warehouse-type` and `--config-json` (or their `--from-file` values). */
export type WarehouseConfig = { warehouseType: WarehouseType; configJson: string };

export function resolveWarehouseConfig(argv: Record<string, unknown>): WarehouseConfig {
  const params = resolveInput<WarehouseTypeParams>(argv, ['warehouse-type', 'config-json']);
  requireKeys(params, ['warehouse-type', 'config-json']);

  return {
    warehouseType: validateWarehouseType(params['warehouse-type']),
    configJson: validateJsonString(ensureJsonString(params['config-json'])),
  };
}
