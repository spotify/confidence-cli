import {
  getOperation,
  listOperation,
  listOptions,
  resourceName,
  runRestOperation,
} from '@network/rest/index.js';
import { ENTITIES } from './api.js';

export async function listEntitiesCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => listOperation(ENTITIES, listOptions(argv)));
}

export async function getEntityCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => getOperation(ENTITIES, resourceName(argv, ENTITIES)));
}
