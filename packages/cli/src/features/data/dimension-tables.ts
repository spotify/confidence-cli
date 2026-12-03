import {
  getOperation,
  listOperation,
  readJsonObject,
  listOptions,
  resourceId,
  resourceName,
  runRestOperation,
} from '@network/rest/index.js';
import { DIMENSION_TABLES, createTableOperation } from './api.js';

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
    return createTableOperation(DIMENSION_TABLES, body, resourceId(argv, DIMENSION_TABLES));
  });
}
