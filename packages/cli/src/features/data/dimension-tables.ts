import { rejectSkipSqlPreview } from './input.js';
import {
  createOperation,
  getOperation,
  listOperation,
  readJsonObject,
  type ResourceType,
  listOptions,
  resourceId,
  resourceName,
  runRestOperation,
} from '@network/rest/index.js';

export const DIMENSION_TABLES: ResourceType = {
  collection: 'dimensionTables',
  service: 'metrics',
  listCommand: 'data dimension-tables list',
  getCommand: (name) => `data dimension-tables get --name ${name}`,
  idParam: 'dimensionTableId',
};

export async function listDimensionTablesCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => listOperation(DIMENSION_TABLES, listOptions(argv)));
}

export async function getDimensionTableCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () =>
    getOperation(DIMENSION_TABLES, resourceName(argv, DIMENSION_TABLES)),
  );
}

export async function createDimensionTableCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const body = readJsonObject(argv['from-file'], 'Dimension table');
    rejectSkipSqlPreview(body);
    return createOperation(DIMENSION_TABLES, body, { id: resourceId(argv, DIMENSION_TABLES) });
  });
}
