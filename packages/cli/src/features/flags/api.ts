import { isDeepStrictEqual } from 'node:util';
import type { JsonObject } from '@spotify-confidence/shared-kernel';
import { apiFailure } from '@spotify-confidence/core';
import {
  checkHint,
  createOperation,
  getResource,
  qualify,
  readResource,
  sendOnce,
  type ResourceType,
  type RestCall,
  type RestOperation,
} from '@network/rest/index.js';
import { resolveClient } from '@features/iam/index.js';
import { shortName } from './format.js';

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

/** A variant to create: the API requires its value. */
type NewVariant = FlagVariant & { value: JsonObject };

export type { FlagResource, FlagRule, NewVariant };

export const FLAGS: ResourceType = {
  service: 'flags',
  collection: 'flags',
  idParam: 'flagId',
  listCommand: 'flags list',
  getCommand: (name) => `flags get ${shortName(name)}`,
};

/** The variants of the flag `flags/<key>`, named `flags/<key>/variants/<variant>`. */
export function variantType(flagName: string): ResourceType {
  return { service: FLAGS.service, collection: `${flagName}/variants` };
}

/**
 * Updates the description and adds variants, keeping the flag's own, since the API replaces the
 * whole variant list. A variant the flag already has is skipped if its value is the same and
 * refused if it differs, rather than changing a live variant's value.
 */
export function updateFlagOperation(opts: {
  name: string;
  description?: string;
  addVariants: NewVariant[];
}): RestOperation {
  const { name, description, addVariants } = opts;
  const body: Record<string, unknown> = {
    ...(description !== undefined ? { description } : {}),
    ...(addVariants.length > 0 ? { variants: addVariants } : {}),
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
      const existing = (flag.data.variants as FlagVariant[] | undefined) ?? [];
      const byName = new Map(existing.map((variant) => [variant.name, variant]));
      const changed = addVariants.filter((variant) => {
        const current = byName.get(variant.name);
        return current !== undefined && !isDeepStrictEqual(current.value, variant.value);
      });
      if (changed.length > 0) {
        return apiFailure(
          `Variant ${changed.map((v) => shortName(v.name)).join(', ')} already exists on flag ${shortName(name)} with a different value. Nothing was changed.`,
        );
      }
      const added = addVariants.filter((variant) => !byName.has(variant.name));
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

/** The flag created when no schema or variants are given: a boolean `enabled` field. */
function booleanFlag(name: string) {
  return {
    schema: { schema: { enabled: { boolSchema: {} } } },
    variants: [
      { name: qualify(variantType(name), 'disabled'), value: { enabled: false } },
      { name: qualify(variantType(name), 'enabled'), value: { enabled: true } },
    ],
  };
}

/** Variants without a schema get the boolean schema, so they must set `enabled`. */
export function createFlagOperation(opts: {
  name: string;
  variants: NewVariant[];
  schema?: JsonObject;
  description?: string;
  client?: string;
}): RestOperation {
  const key = shortName(opts.name);
  const given = opts.schema !== undefined || opts.variants.length > 0;
  const { schema, variants } = given
    ? { schema: opts.schema ?? booleanFlag(opts.name).schema, variants: opts.variants }
    : booleanFlag(opts.name);
  const body = {
    schema,
    variants,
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
  let cumulativePct = 0;
  const values = Object.values(allocations);
  const assignments: Record<string, unknown>[] = variants.map((variant, index) => {
    cumulativePct += values[index];
    const upper = Math.min(BUCKET_COUNT, Math.round((cumulativePct * BUCKET_COUNT) / 100));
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
  const variants = Object.keys(allocations).map((variant) => qualify(variantType(name), variant));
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
