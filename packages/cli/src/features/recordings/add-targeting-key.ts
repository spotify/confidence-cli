import { requireString } from '@spotify-confidence/core';
import { runRestOperation } from '@network/rest/index.js';
import { resolveInput } from '@input/index.js';
import { requireKeys } from '@utils/index.js';
import { addTargetingKeyOperation } from './api.js';

type FieldParams = {
  'field-name': string;
  'field-type': string;
  'display-name': string | undefined;
  'is-entity': boolean;
  'entity-reference': string | undefined;
  client: string[] | undefined;
};

export async function addTargetingKey(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const params = resolveInput<FieldParams>(argv, [
      'field-name',
      'field-type',
      'display-name',
      'is-entity',
      'entity-reference',
      'client',
    ]);
    requireKeys(params, ['field-name', 'field-type']);
    return addTargetingKeyOperation({
      field: requireString(params['field-name'], '--field-name'),
      type: params['field-type'],
      displayName: params['display-name'],
      isEntity: params['is-entity'] !== false,
      entityReference: params['entity-reference'],
      clients: params.client ?? [],
    });
  });
}
