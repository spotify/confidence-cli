import type { JsonObject } from '@spotify-confidence/shared-kernel';
import { apiFailure } from '@spotify-confidence/core';
import {
  checkHint,
  createOperation,
  getResource,
  readResource,
  sendOnce,
  type ResourceType,
  type RestCall,
  type RestOperation,
} from '@network/rest/index.js';
import { resolveClient } from '@features/iam/index.js';
import { shortName, variantResourceName } from './format.js';
import type { VariantInput } from './input.js';

type FlagVariant = {
  name: string;
  displayName?: string;
  description?: string;
  value?: JsonObject;
};

type FlagRule = {
  name: string;
  enabled?: boolean;
  assignmentSpec?: JsonObject;
  targetingKeySelector?: string;
};

type FlagResource = {
  name: string;
  flagId?: string;
  displayName?: string;
  description?: string;
  enabled?: boolean;
  archived?: boolean;
  schema?: JsonObject;
  variants?: FlagVariant[];
  rules?: FlagRule[];
  createTime?: string;
  updateTime?: string;
};

export type { FlagResource, FlagRule };

export const FLAGS: ResourceType = {
  service: 'flags',
  collection: 'flags',
  idParam: 'flagId',
  listCommand: 'flags list',
  getCommand: (name) => `flags get ${shortName(name)}`,
};

/**
 * Updates the description and adds variants. Variants the flag already has are skipped, since
 * the API replaces the whole variant list.
 */
export function updateFlagOperation(opts: {
  name: string;
  description?: string;
  addVariants: VariantInput[];
}): RestOperation {
  const { name, description, addVariants } = opts;
  const key = shortName(name);
  const body: Record<string, unknown> = {
    ...(description !== undefined ? { description } : {}),
    ...(addVariants.length > 0
      ? {
          variants: addVariants.map((variant) => ({
            name: variantResourceName(key, variant.key),
            value: variant.value,
          })),
        }
      : {}),
  };
  const request: RestCall = {
    method: 'PATCH',
    path: `/v1/${name}`,
    params: { updateMask: Object.keys(body).join(',') },
    body,
  };
  const send = (finalBody: Record<string, unknown>) => (token: string) =>
    sendOnce(
      token,
      FLAGS.service,
      { ...request, body: finalBody },
      { read: (data) => readResource(FLAGS, data, name), check: checkHint(FLAGS, name) },
    );
  if (addVariants.length === 0) return { request, run: send(body) };

  return {
    request,
    local: { keepsExistingVariants: true },
    run: async (token) => {
      const flag = await getResource(token, FLAGS, name);
      if (!flag.ok) return flag;
      const existing = (flag.data.variants as { name: string }[] | undefined) ?? [];
      const known = new Set(existing.map((variant) => variant.name));
      const added = (body.variants as { name: string }[]).filter((v) => !known.has(v.name));
      return send({ ...body, variants: [...existing, ...added] })(token);
    },
  };
}

export function archiveFlagOperation(name: string): RestOperation {
  const request: RestCall = { method: 'POST', path: `/v1/${name}:archive` };
  return {
    request,
    confirm: `Archive flag "${shortName(name)}"? This cannot be undone.`,
    run: (token) =>
      sendOnce(token, FLAGS.service, request, {
        read: (data) => readResource(FLAGS, data, name),
        check: checkHint(FLAGS, name),
      }),
  };
}

const SEGMENTS: ResourceType = { service: 'flags', collection: 'segments' };

const BOOLEAN_SCHEMA = { schema: { enabled: { boolSchema: {} } } };

/**
 * Creates a flag with the given schema and variants. Without either it creates a boolean
 * `enabled` flag with `disabled` and `enabled` variants; a custom schema without variants
 * creates no variants.
 */
export function createFlagOperation(opts: {
  name: string;
  variants: VariantInput[];
  schema?: JsonObject;
  description?: string;
  client?: string;
}): RestOperation {
  const key = shortName(opts.name);
  const body = {
    schema: opts.schema ?? BOOLEAN_SCHEMA,
    variants:
      opts.variants.length > 0
        ? opts.variants.map((variant) => ({
            name: variantResourceName(key, variant.key),
            value: variant.value,
          }))
        : opts.schema
          ? []
          : [
              { name: variantResourceName(key, 'disabled'), value: { enabled: false } },
              { name: variantResourceName(key, 'enabled'), value: { enabled: true } },
            ],
    ...(opts.description ? { description: opts.description } : {}),
  };
  const create = createOperation(FLAGS, body, { id: key });
  const { client } = opts;
  if (client === undefined) return create;

  return {
    ...create,
    local: { client },
    run: async (token) => {
      const resolved = await resolveClient(token, client);
      if (!resolved.ok) return resolved;
      return createOperation(FLAGS, { ...body, clients: [resolved.data] }, { id: key }).run(token);
    },
  };
}

/** Adds the client to the flag or removes it; sends nothing if the flag is already in that state. */
export function toggleFlagOperation(opts: {
  name: string;
  client: string;
  enabled: boolean;
}): RestOperation {
  const { name, client, enabled } = opts;
  const request: RestCall = {
    method: 'PATCH',
    path: `/v1/${name}`,
    params: { updateMask: 'clients' },
  };
  return {
    request,
    local: { client, enabled },
    run: async (token) => {
      const resolved = await resolveClient(token, client);
      if (!resolved.ok) return resolved;
      const flag = await getResource(token, FLAGS, name);
      if (!flag.ok) return flag;

      const clients = (flag.data.clients as string[] | undefined) ?? [];
      if (clients.includes(resolved.data) === enabled) return flag;
      const next = enabled
        ? [...clients, resolved.data]
        : clients.filter((existing) => existing !== resolved.data);
      return sendOnce(
        token,
        FLAGS.service,
        { ...request, body: { clients: next } },
        { read: (data) => readResource(FLAGS, data, name), check: checkHint(FLAGS, name) },
      );
    },
  };
}

// Rule percentages are turned into ranges of this many buckets (0.01% steps).
const BUCKET_COUNT = 10_000;

function assignmentSpec(variants: string[], allocations: Record<string, number>) {
  let lower = 0;
  const assignments: Record<string, unknown>[] = variants.map((variant, index) => {
    const upper = lower + Math.round((Object.values(allocations)[index] * BUCKET_COUNT) / 100);
    const assignment = {
      assignmentId: variant,
      variant: { variant },
      bucketRanges: [{ lower, upper }],
    };
    lower = upper;
    return assignment;
  });
  if (lower < BUCKET_COUNT) {
    assignments.push({
      assignmentId: 'fallthrough',
      fallthrough: {},
      bucketRanges: [{ lower, upper: BUCKET_COUNT }],
    });
  }
  return { bucketCount: BUCKET_COUNT, assignments };
}

/**
 * Adds a rule splitting traffic by `allocations` (variant key to percentage), on a new segment
 * that targets everyone. Unallocated traffic falls through to the next rule.
 */
export function addRuleOperation(opts: {
  name: string;
  allocations: Record<string, number>;
  targetingKey: string;
}): RestOperation {
  const { name, allocations, targetingKey } = opts;
  const key = shortName(name);
  const variants = Object.keys(allocations).map((variant) => variantResourceName(key, variant));
  const segmentRequest: RestCall = {
    method: 'POST',
    path: `/v1/${SEGMENTS.collection}`,
    body: { flag: name, allocation: { proportion: { value: '1.0' } }, targeting: {} },
  };
  const rule = {
    enabled: true,
    assignmentSpec: assignmentSpec(variants, allocations),
    targetingKeySelector: targetingKey,
    labels: { cliCreated: 'true', ruleType: 'conditional_targeting' },
  };
  const ruleRequest: RestCall = { method: 'POST', path: `/v1/${name}/rules`, body: rule };
  const check = checkHint(FLAGS, name);

  return {
    request: segmentRequest,
    local: { then: ruleRequest },
    run: async (token) => {
      const flag = await getResource(token, FLAGS, name);
      if (!flag.ok) return flag;
      const known = ((flag.data.variants as { name: string }[] | undefined) ?? []).map(
        (variant) => variant.name,
      );
      const missing = variants.filter((variant) => !known.includes(variant));
      if (missing.length > 0) {
        return apiFailure(
          `Variant ${missing.map(shortName).join(', ')} does not exist on flag ${key}. Available variants: ${known.map(shortName).join(', ')}.`,
        );
      }

      const segment = await sendOnce(token, FLAGS.service, segmentRequest, {
        read: (data) => readResource(SEGMENTS, data),
        check,
      });
      if (!segment.ok) return segment;

      const created = await sendOnce(
        token,
        FLAGS.service,
        { ...ruleRequest, body: { ...rule, segment: segment.data.name } },
        { read: (data) => readResource(FLAGS, data), check },
      );
      if (created.ok) return created;
      return apiFailure(
        `${created.error.message} Segment ${segment.data.name} was created but no rule uses it.`,
      );
    },
  };
}
