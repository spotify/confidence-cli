import { requireString } from '@spotify-confidence/core';
import { runRestOperation } from '@network/rest/index.js';
import { resolveInput } from '@input/index.js';
import { requireKeys } from '@utils/index.js';
import { addTargetingKeyOperation } from './api.js';
import { kindOf } from './context-fields.js';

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
    const field = requireString(params['field-name'], '--field-name');
    return addTargetingKeyOperation({
      field,
      kind: kindOf(params['field-type']),
      displayName: params['display-name'],
      entity:
        params['is-entity'] === false
          ? undefined
          : (params['entity-reference'] ?? `entities/${field}`),
      clients: params.client ?? [],
    });
  });
}
