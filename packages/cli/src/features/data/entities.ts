import { getOperation, listOperation } from './operations.js';
import type { ResourceType } from './resources.js';
import { listOptions, resourceName } from './options.js';
import { executeDataRequest } from './request.js';

export const ENTITIES: ResourceType = { service: 'metrics', collection: 'entities' };

export async function listEntitiesCmd(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () => listOperation(ENTITIES, listOptions(argv)));
}

export async function getEntityCmd(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () => getOperation(ENTITIES, resourceName(argv, ENTITIES)));
}
