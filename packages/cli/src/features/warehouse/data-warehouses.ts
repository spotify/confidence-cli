import { listOptions, resourceName, runRestOperation } from '@network/rest/index.js';
import { getWarehouseOperation, listWarehousesOperation, WAREHOUSES } from './api.js';

export async function listWarehousesCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => listWarehousesOperation(listOptions(argv)));
}

export async function getWarehouseCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => getWarehouseOperation(resourceName(argv, WAREHOUSES)));
}
