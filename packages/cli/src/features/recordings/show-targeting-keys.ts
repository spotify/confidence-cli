import { isRecord, requireString } from '@spotify-confidence/core';
import { executeDataRequest, send, type DataRequest } from '@features/data/index.js';
import { resolveClient } from '@features/flags/index.js';

const DERIVE_PATH = '/v1/clientEvaluationContextSchema:derive';
const KINDS: Record<string, string> = {
  STRING_KIND: 'string',
  NUMBER_KIND: 'number',
  BOOL_KIND: 'boolean',
  NULL_KIND: 'null',
};
const SEMANTIC_TYPES = ['version', 'date', 'timestamp', 'country', 'enumType', 'entityReference'];

type ContextField = {
  name: string;
  displayName: string;
  types: string;
  entity: boolean;
  semanticType: string;
};

function readFields(data: unknown): ContextField[] {
  const merged = isRecord(data) && isRecord(data.mergedSchema) ? data.mergedSchema.schema : {};
  const schema = isRecord(merged) ? merged : {};
  return Object.entries(schema)
    .filter((entry): entry is [string, Record<string, unknown>] => isRecord(entry[1]))
    .filter(([, field]) => field.hidden !== true)
    .map(([name, field]) => {
      const semantic = isRecord(field.semanticType) ? field.semanticType : {};
      const types = Array.isArray(field.types) ? field.types : [];
      return {
        name,
        displayName: typeof field.displayName === 'string' ? field.displayName : '',
        types: [...new Set(types.map((kind) => KINDS[String(kind)] ?? 'unknown'))].join(' | '),
        entity: semantic.entityReference !== undefined,
        semanticType: SEMANTIC_TYPES.find((type) => semantic[type] !== undefined) ?? '',
      };
    })
    .sort((a, b) => Number(b.entity) - Number(a.entity) || a.name.localeCompare(b.name));
}

export async function showTargetingKeys(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () => {
    const client = requireString(argv.client, 'Client');
    const request: DataRequest = { method: 'POST', path: DERIVE_PATH, body: { clients: [client] } };
    return {
      request,
      local: { client },
      list: { key: 'fields', columns: ['name', 'displayName', 'types', 'entity', 'semanticType'] },
      run: async (token) => {
        const resolved = await resolveClient(token, client);
        if (!resolved.ok) return resolved;
        const result = await send(token, 'flags', {
          ...request,
          body: { clients: [resolved.data] },
        });
        return result.ok ? { ok: true, data: { fields: readFields(result.data) } } : result;
      },
    };
  });
}
