import { requireString } from '@spotify-confidence/core';
import {
  executeDataRequest,
  readResource,
  sendOnce,
  type DataRequest,
  type ResourceType,
} from '@features/data/index.js';
import { resolveClient } from '@features/flags/index.js';
import { resolveInput } from '@input/index.js';
import { requireKeys } from '@utils/index.js';

const FIELD_OVERRIDES: ResourceType = {
  service: 'flags',
  collection: 'evaluationContextFieldOverrides',
};

const KINDS: Record<string, string> = {
  string: 'STRING_KIND',
  number: 'NUMBER_KIND',
  double: 'NUMBER_KIND',
  integer: 'NUMBER_KIND',
  int: 'NUMBER_KIND',
  boolean: 'BOOL_KIND',
  bool: 'BOOL_KIND',
};

type FieldParams = {
  'field-name': string;
  'field-type': string;
  'display-name': string | undefined;
  'is-entity': boolean;
  'entity-reference': string | undefined;
  client: string[] | undefined;
};

function fieldKind(type: string): string {
  const kind = KINDS[type.toLowerCase()];
  if (kind === undefined) {
    throw new Error(`Unsupported field type "${type}". Use string, number or boolean.`);
  }
  return kind;
}

export async function addTargetingKey(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () => {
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
    const body: Record<string, unknown> = {
      field,
      kind: fieldKind(params['field-type']),
      ...(params['display-name'] ? { displayName: params['display-name'] } : {}),
      ...(params['is-entity'] !== false
        ? {
            semanticType: {
              entityReference: { entity: params['entity-reference'] ?? `entities/${field}` },
            },
          }
        : {}),
      ...(clients.length > 0 ? { clients } : {}),
    };
    const request: DataRequest = {
      method: 'POST',
      path: `/v1/${FIELD_OVERRIDES.collection}`,
      body,
    };
    const check = `Check "confidence recordings targeting-key show <client>"`;
    return {
      request,
      run: async (token) => {
        const resolved: string[] = [];
        for (const client of clients) {
          const result = await resolveClient(token, client);
          if (!result.ok) return result;
          resolved.push(result.data);
        }
        const send = {
          ...request,
          body: { ...body, ...(resolved.length ? { clients: resolved } : {}) },
        };
        return sendOnce(token, 'flags', send, {
          read: (data) => readResource(FIELD_OVERRIDES, data),
          check,
        });
      },
    };
  });
}
