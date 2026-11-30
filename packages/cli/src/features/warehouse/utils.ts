import { WAREHOUSE_TYPES, type WarehouseType } from '@spotify-confidence/core';

export function validateWarehouseType(value: string): WarehouseType {
  if (!(WAREHOUSE_TYPES as readonly string[]).includes(value)) {
    throw new Error(
      `Unknown warehouse type "${value}". Valid types: ${WAREHOUSE_TYPES.join(', ')}`,
    );
  }

  return value as WarehouseType;
}
