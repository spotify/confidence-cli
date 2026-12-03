import { isRecord, type CallToolResult } from '@spotify-confidence/core';
import { mcpCallTool, serverOpts } from '@network/index.js';
import {
  createOperation,
  qualify,
  renderList,
  send,
  type ResourceType,
  type RestCall,
  type RestOperation,
} from '@network/rest/index.js';
import { resolveClient, resolveClients } from '@features/iam/index.js';
import { ENTITIES } from '@features/data/index.js';

export async function listRecordingPolicies(
  token: string,
  opts?: { pageToken?: string },
): Promise<CallToolResult> {
  return mcpCallTool(serverOpts(token), 'listRecordingPolicies', {
    pageToken: opts?.pageToken,
  });
}

export async function createRecordingPolicy(
  token: string,
  displayName: string,
  clientName: string,
): Promise<CallToolResult> {
  return mcpCallTool(serverOpts(token), 'createRecordingPolicy', {
    displayName,
    clientName,
  });
}

export async function getRecordingPolicy(
  token: string,
  recordingPolicy: string,
): Promise<CallToolResult> {
  return mcpCallTool(serverOpts(token), 'getRecordingPolicy', {
    recordingPolicy,
  });
}

type AddRecordingRuleParams = {
  recordingPolicy: string;
  displayName: string;
  targetingKeySelector: string;
  stableAudiencePercentage: number;
  sessionSampleRate: number;
  enabled: boolean;
};

export async function addRecordingRule(
  token: string,
  params: AddRecordingRuleParams,
): Promise<CallToolResult> {
  return mcpCallTool(serverOpts(token), 'addRecordingRule', params);
}

export async function setRecordingRuleEnabled(
  token: string,
  rule: string,
  enabled: boolean,
): Promise<CallToolResult> {
  return mcpCallTool(serverOpts(token), 'setRecordingRuleEnabled', {
    recordingRule: rule,
    enabled,
  });
}

const FIELD_OVERRIDES: ResourceType = {
  service: 'flags',
  collection: 'evaluationContextFieldOverrides',
  listCommand: 'recordings targeting-key show <client>',
};

/** EvaluationContextSchemaField.Kind (confidence.flags.admin.v1), by the type name the CLI shows. */
const KINDS = {
  string: 'STRING_KIND',
  number: 'NUMBER_KIND',
  boolean: 'BOOL_KIND',
  null: 'NULL_KIND',
} as const;

const ALIASES: Record<string, keyof typeof KINDS> = {
  double: 'number',
  integer: 'number',
  int: 'number',
  bool: 'boolean',
};

/** The proto kind for a `--field-type` such as `string`, `int` or `bool`. */
function kindOf(type: string): string {
  const name = type.toLowerCase();
  const kind = KINDS[(ALIASES[name] ?? name) as keyof typeof KINDS];
  if (kind === undefined || kind === KINDS.null) {
    throw new Error(`Unsupported field type "${type}". Use string, number or boolean.`);
  }
  return kind;
}

/** The type name for a proto kind, or `unknown`. */
function typeOf(kind: unknown): string {
  return Object.entries(KINDS).find(([, value]) => value === kind)?.[0] ?? 'unknown';
}

const DERIVE_PATH = '/v1/clientEvaluationContextSchema:derive';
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
        types: [...new Set(types.map((kind) => typeOf(kind)))].join(' | '),
        entity: semantic.entityReference !== undefined,
        semanticType: SEMANTIC_TYPES.find((type) => semantic[type] !== undefined) ?? '',
      };
    })
    .sort((a, b) => Number(b.entity) - Number(a.entity) || a.name.localeCompare(b.name));
}

/** The client's evaluation context fields as seen in recent recordings, entity fields first. */
export function showTargetingKeysOperation(client: string): RestOperation {
  const request: RestCall = { method: 'POST', path: DERIVE_PATH, body: { clients: [client] } };
  return {
    request,
    local: { client },
    render: renderList('fields', ['name', 'displayName', 'types', 'entity', 'semanticType']),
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
}

export function addTargetingKeyOperation(opts: {
  field: string;
  type: string;
  displayName?: string;
  isEntity: boolean;
  entityReference?: string;
  clients: string[];
}): RestOperation {
  const entity = opts.isEntity
    ? (opts.entityReference ?? qualify(ENTITIES, opts.field))
    : undefined;
  const body = (clientNames: string[]): Record<string, unknown> => ({
    field: opts.field,
    kind: kindOf(opts.type),
    ...(opts.displayName ? { displayName: opts.displayName } : {}),
    ...(entity ? { semanticType: { entityReference: { entity } } } : {}),
    ...(clientNames.length > 0 ? { clients: clientNames } : {}),
  });
  return {
    ...createOperation(FIELD_OVERRIDES, body(opts.clients)),
    run: async (token) => {
      const resolved = await resolveClients(token, opts.clients);
      if (!resolved.ok) return resolved;
      return createOperation(FIELD_OVERRIDES, body(resolved.data)).run(token);
    },
  };
}
