import { requireString } from '@spotify-confidence/core';
import { createOperation, runRestOperation } from '@network/rest/index.js';
import { resolveClients } from '@features/iam/index.js';
import { resolveInput } from '@input/index.js';
import { requireKeys } from '@utils/index.js';
import { FIELD_OVERRIDES, kindOf } from './context-fields.js';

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
    const clients = params.client ?? [];
    const body = (clientNames: string[]): Record<string, unknown> => ({
      field,
      kind: kindOf(params['field-type']),
      ...(params['display-name'] ? { displayName: params['display-name'] } : {}),
      ...(params['is-entity'] !== false
        ? {
            semanticType: {
              entityReference: { entity: params['entity-reference'] ?? `entities/${field}` },
            },
          }
        : {}),
      ...(clientNames.length > 0 ? { clients: clientNames } : {}),
    });
    return {
      ...createOperation(FIELD_OVERRIDES, body(clients)),
      run: async (token) => {
        const resolved = await resolveClients(token, clients);
        if (!resolved.ok) return resolved;
        return createOperation(FIELD_OVERRIDES, body(resolved.data)).run(token);
      },
    };
  });
}
