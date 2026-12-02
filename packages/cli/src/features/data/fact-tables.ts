import { createOperation, getOperation, listOperation } from './operations.js';
import { readJsonObject, rejectSkipSqlPreview } from './input.js';
import type { CreatableType } from './resources.js';
import { listOptions, resourceId, resourceName } from './options.js';
import { executeDataRequest } from './request.js';

export const FACT_TABLES: CreatableType = {
  collection: 'factTables',
  service: 'metrics',
  listCommand: 'data fact-tables list',
  getCommand: (name) => `data fact-tables get --name ${name}`,
  idParam: 'factTableId',
};

export async function listFactTablesCmd(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () => listOperation(FACT_TABLES, listOptions(argv)));
}

export async function getFactTableCmd(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () => getOperation(FACT_TABLES, resourceName(argv, FACT_TABLES)));
}

export async function createFactTableCmd(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () => {
    const body = readJsonObject(argv['from-file'], 'Fact table');
    rejectSkipSqlPreview(body);
    return createOperation(FACT_TABLES, body, resourceId(argv, FACT_TABLES));
  });
}
