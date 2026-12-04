import { apiFailure, isRecord } from '@spotify-confidence/core';
import { isJsonOutput, message, print } from '@output/index.js';
import {
  checkHint,
  checkResourceName,
  createOperation,
  getResource,
  listOperation,
  listResources,
  qualify,
  readResource,
  renderList,
  send,
  sendOnce,
  type ListOptions,
  type ResourceType,
  type RestCall,
  type RestOperation,
} from '@network/rest/index.js';
import { resolveClient, resolveClients } from '@features/iam/index.js';
import { ENTITIES } from '@features/data/index.js';

export const RECORDING_POLICIES: ResourceType = {
  service: 'recording',
  collection: 'recordingPolicies',
  listCommand: 'recordings policy list',
  getCommand: (name) => `recordings policy get ${name}`,
};

const SEGMENTS: ResourceType = { service: 'flags', collection: 'segments' };

type RecordingPolicy = { name: string; displayName?: string; clients?: string[] };
type RecordingRule = {
  name: string;
  enabled?: boolean;
  segment?: string;
  sessionSampleRate?: number;
  targetingKeySelector?: string;
  order?: number;
  labels?: Record<string, string>;
};

function rulesOf(policy: string): ResourceType {
  return { service: 'recording', collection: `${policy}/rules`, field: 'recordingRules' };
}

/** Accepts a policy ID or its full `recordingPolicies/<id>` name. */
export function policyName(policy: string): string {
  const name = policy.startsWith(`${RECORDING_POLICIES.collection}/`)
    ? policy
    : qualify(RECORDING_POLICIES, policy);
  checkResourceName(name, RECORDING_POLICIES);
  return name;
}

function ruleName(rule: string): string {
  if (!/^recordingPolicies\/[A-Za-z0-9_-]+\/rules\/[A-Za-z0-9_-]+$/u.test(rule)) {
    throw new Error('Rule must be a full name such as recordingPolicies/<policy>/rules/<rule>.');
  }
  return rule;
}

function policySummary(policy: RecordingPolicy) {
  return {
    name: policy.name,
    displayName: policy.displayName ?? '',
    clients: policy.clients ?? [],
  };
}

function ruleSummary(rule: RecordingRule) {
  return {
    name: rule.name,
    displayName: rule.labels?.displayName ?? '',
    enabled: rule.enabled === true,
    segment: rule.segment ?? '',
    sessionSampleRate: rule.sessionSampleRate ?? 1,
    targetingKeySelector: rule.targetingKeySelector ?? '',
  };
}

export function listPoliciesOperation(options: ListOptions): RestOperation {
  const operation = listOperation(RECORDING_POLICIES, options);
  return {
    ...operation,
    render: (data, flags) => {
      const { recordingPolicies = [], nextPageToken } = data as {
        recordingPolicies?: RecordingPolicy[];
        nextPageToken?: string;
      };
      const policies = recordingPolicies.map(policySummary);
      print({
        data: policies.map((p) => ({
          name: p.name,
          displayName: p.displayName || '(unnamed)',
          clients: p.clients.join(', '),
        })),
        columns: [
          { key: 'name', header: 'Name' },
          { key: 'displayName', header: 'Display Name', width: 20 },
          { key: 'clients', header: 'Clients' },
        ],
        json: policies,
        nextPageToken,
        flags,
        empty: 'No recording policies found.',
      });
    },
  };
}

/** The policy and its rules in evaluation order. */
export function getPolicyOperation(policy: string): RestOperation {
  const name = policyName(policy);
  return {
    request: { method: 'GET', path: `/v1/${name}` },
    local: { then: { method: 'GET', path: `/v1/${name}/rules`, all: true } },
    run: async (token) => {
      const found = await getResource(token, RECORDING_POLICIES, name);
      if (!found.ok) return found;
      const rules = await listResources(token, rulesOf(name), { all: true });
      if (!rules.ok) return rules;
      const ordered = ((rules.data.recordingRules ?? []) as RecordingRule[])
        .slice()
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      return {
        ok: true,
        data: {
          ...policySummary(found.data as RecordingPolicy),
          rules: ordered.map(ruleSummary),
        },
      };
    },
    render: (data, flags) => {
      const detail = data as ReturnType<typeof policySummary> & {
        rules: ReturnType<typeof ruleSummary>[];
      };
      print({
        data: {
          Name: detail.name,
          'Display Name': detail.displayName || '(unnamed)',
          Clients: detail.clients.join(', '),
        },
        json: detail,
        flags,
      });
      if (isJsonOutput(flags)) return;
      if (detail.rules.length === 0) {
        message('\nNo rules configured.');
        return;
      }
      message('');
      message('Rules:');
      print({
        data: detail.rules.map((r) => ({
          name: r.name,
          displayName: r.displayName || '(unnamed)',
          enabled: r.enabled ? 'yes' : 'no',
          audience: r.segment || 'all users',
          sampleRate: String(r.sessionSampleRate),
        })),
        columns: [
          { key: 'name', header: 'Name' },
          { key: 'displayName', header: 'Display Name', width: 20 },
          { key: 'enabled', header: 'Enabled', width: 7 },
          { key: 'audience', header: 'Audience Segment' },
          { key: 'sampleRate', header: 'Sample Rate' },
        ],
        flags,
        empty: 'No rules.',
      });
    },
  };
}

/** Creates a policy for one client, given as `clients/<id>` or its display name. */
export function createPolicyOperation(opts: {
  displayName: string;
  client: string;
}): RestOperation {
  const body = (client: string) => ({ displayName: opts.displayName, clients: [client] });
  const request: RestCall = {
    method: 'POST',
    path: `/v1/${RECORDING_POLICIES.collection}`,
    body: body(opts.client),
  };
  return {
    request,
    run: async (token) => {
      const resolved = await resolveClient(token, opts.client);
      if (!resolved.ok) return resolved;
      return sendOnce(
        token,
        RECORDING_POLICIES.service,
        { ...request, body: body(resolved.data) },
        {
          read: (data) => policySummary(readResource(RECORDING_POLICIES, data) as RecordingPolicy),
          check: checkHint(RECORDING_POLICIES),
        },
      );
    },
  };
}

/**
 * Adds a rule to the end of a policy. Like the Confidence app, it first creates a segment that
 * holds the stable audience share, then the rule that records that segment's sessions.
 */
export function addRuleOperation(opts: {
  policy: string;
  displayName: string;
  targetingKey: string;
  audiencePercentage: number;
  sampleRate: number;
  enabled: boolean;
}): RestOperation {
  const policy = policyName(opts.policy);
  const proportion = String(opts.audiencePercentage / 100);
  const segmentRequest: RestCall = {
    method: 'POST',
    path: `/v1/${SEGMENTS.collection}`,
    body: {
      displayName: opts.displayName,
      allocation: { proportion: { value: proportion } },
      labels: { cliCreated: 'true' },
    },
  };
  const rule = {
    enabled: opts.enabled,
    sessionSampleRate: opts.sampleRate,
    targetingKeySelector: opts.targetingKey,
    labels: { cliCreated: 'true', displayName: opts.displayName },
  };
  const ruleRequest: RestCall = { method: 'POST', path: `/v1/${policy}/rules`, body: rule };
  const check = checkHint(RECORDING_POLICIES, policy);

  return {
    request: segmentRequest,
    local: { then: ruleRequest },
    run: async (token) => {
      const found = await getResource(token, RECORDING_POLICIES, policy);
      if (!found.ok) return found;

      const segment = await sendOnce(token, SEGMENTS.service, segmentRequest, {
        read: (data) => readResource(SEGMENTS, data),
        check: 'Check the segments in the Confidence app',
      });
      if (!segment.ok) return segment;

      const created = await sendOnce(
        token,
        RECORDING_POLICIES.service,
        { ...ruleRequest, body: { ...rule, segment: segment.data.name } },
        {
          read: (data) => ruleSummary(readResource(rulesOf(policy), data) as RecordingRule),
          check,
        },
      );
      if (created.ok) return created;
      return apiFailure(
        `${created.error.message} Segment ${segment.data.name} was created but no rule uses it.`,
      );
    },
  };
}

export function setRuleEnabledOperation(rule: string, enabled: boolean): RestOperation {
  const name = ruleName(rule);
  const request: RestCall = {
    method: 'PATCH',
    path: `/v1/${name}`,
    params: { updateMask: 'enabled' },
    body: { enabled },
  };
  const policy = name.slice(0, name.indexOf('/rules/'));
  return {
    request,
    run: (token) =>
      sendOnce(token, RECORDING_POLICIES.service, request, {
        read: (data) => ruleSummary(readResource(rulesOf(policy), data, name) as RecordingRule),
        check: checkHint(RECORDING_POLICIES, policy),
      }),
  };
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
