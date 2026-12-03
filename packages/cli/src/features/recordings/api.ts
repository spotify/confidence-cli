import {
  createOperation,
  renderList,
  send,
  type RestCall,
  type RestOperation,
} from '@network/rest/index.js';
import { resolveClient, resolveClients } from '@features/iam/index.js';
import { FIELD_OVERRIDES, typeOf } from './context-fields.js';
import { isRecord, type CallToolResult } from '@spotify-confidence/core';
import { mcpCallTool, serverOpts } from '@network/index.js';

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
      const result = await send(token, 'flags', { ...request, body: { clients: [resolved.data] } });
      return result.ok ? { ok: true, data: { fields: readFields(result.data) } } : result;
    },
  };
}

/** Creates a context field override, marking it an entity reference when `entity` is set. */
export function addTargetingKeyOperation(opts: {
  field: string;
  kind: string;
  displayName?: string;
  entity?: string;
  clients: string[];
}): RestOperation {
  const body = (clientNames: string[]): Record<string, unknown> => ({
    field: opts.field,
    kind: opts.kind,
    ...(opts.displayName ? { displayName: opts.displayName } : {}),
    ...(opts.entity ? { semanticType: { entityReference: { entity: opts.entity } } } : {}),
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
