import {
  getOperation,
  listOperation,
  listOptions,
  resourceName,
  runRestOperation,
  type ResourceType,
} from '@network/rest/index.js';

export const ENTITIES: ResourceType = { service: 'metrics', collection: 'entities' };

export async function listEntitiesCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => listOperation(ENTITIES, listOptions(argv)));
}

export async function getEntityCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => getOperation(ENTITIES, resourceName(argv, ENTITIES)));
}
