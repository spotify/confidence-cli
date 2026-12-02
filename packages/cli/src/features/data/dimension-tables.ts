import { createOperation, getOperation, listOperation } from './operations.js';
import { readJsonObject, rejectSkipSqlPreview } from './input.js';
import type { CreatableType } from './resources.js';
import { listOptions, resourceId, resourceName } from './options.js';
import { executeDataRequest } from './request.js';

export const DIMENSION_TABLES: CreatableType = {
  collection: 'dimensionTables',
  service: 'metrics',
  listCommand: 'data dimension-tables list',
  getCommand: (name) => `data dimension-tables get --name ${name}`,
  idParam: 'dimensionTableId',
};

export async function listDimensionTablesCmd(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () => listOperation(DIMENSION_TABLES, listOptions(argv)));
}

export async function getDimensionTableCmd(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () =>
    getOperation(DIMENSION_TABLES, resourceName(argv, DIMENSION_TABLES)),
  );
}

export async function createDimensionTableCmd(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () => {
    const body = readJsonObject(argv['from-file'], 'Dimension table');
    rejectSkipSqlPreview(body);
    return createOperation(DIMENSION_TABLES, body, resourceId(argv, DIMENSION_TABLES));
  });
}
