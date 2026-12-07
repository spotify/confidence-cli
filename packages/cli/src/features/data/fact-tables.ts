import {
  getOperation,
  listOperation,
  listOptions,
  readJsonObject,
  resourceId,
  resourceName,
  runRestOperation,
} from '@network/rest/index.js';
import { FACT_TABLES, createTableOperation } from './api.js';

export async function listFactTablesCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => listOperation(FACT_TABLES, listOptions(argv)));
}

export async function getFactTableCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => getOperation(FACT_TABLES, resourceName(argv, FACT_TABLES)));
}

export async function createFactTableCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const body = readJsonObject(argv['from-file'], 'Fact table');
    return createTableOperation(FACT_TABLES, body, resourceId(argv, FACT_TABLES));
  });
}
