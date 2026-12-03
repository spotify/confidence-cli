import {
  createOperation,
  getOperation,
  listOperation,
  listOptions,
  readJsonObject,
  resourceId,
  resourceName,
  runRestOperation,
  type ResourceType,
} from '@network/rest/index.js';
import { rejectSkipSqlPreview } from './input.js';

export const FACT_TABLES: ResourceType = {
  collection: 'factTables',
  service: 'metrics',
  listCommand: 'data fact-tables list',
  getCommand: (name) => `data fact-tables get --name ${name}`,
  idParam: 'factTableId',
};

export async function listFactTablesCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => listOperation(FACT_TABLES, listOptions(argv)));
}

export async function getFactTableCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => getOperation(FACT_TABLES, resourceName(argv, FACT_TABLES)));
}

export async function createFactTableCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const body = readJsonObject(argv['from-file'], 'Fact table');
    rejectSkipSqlPreview(body);
    return createOperation(FACT_TABLES, body, { id: resourceId(argv, FACT_TABLES) });
  });
}
