import type { JsonObject } from '@spotify-confidence/shared-kernel';
import { apiFailure, extractRegion, type ApiResponse } from '@spotify-confidence/core';
import { apiRequest } from '@network/index.js';
import {
  checkHint,
  createOperation,
  getOperation,
  getResource,
  readResource,
  sendOnce,
  type ResourceType,
  type RestCall,
  type RestOperation,
} from '@network/rest/index.js';
import { resolveClient } from '@features/iam/index.js';
import { shortName, variantResourceName } from './format.js';

function restOpts(token: string) {
  return { token, region: extractRegion(token), service: 'flags' } as const;
}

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

type FlagListResponse = {
  flags: FlagResource[];
  nextPageToken?: string;
};

export type { FlagResource, FlagRule };

export async function listFlags(
  token: string,
  opts?: { pageToken?: string },
): Promise<ApiResponse<FlagListResponse>> {
  const params: Record<string, string> = {};
  if (opts?.pageToken) params.page_token = opts.pageToken;

  return apiRequest<FlagListResponse>({
    ...restOpts(token),
    path: '/v1/flags',
    params: Object.keys(params).length > 0 ? params : undefined,
  });
}

export async function getFlag(token: string, flagKey: string): Promise<ApiResponse<FlagResource>> {
  return apiRequest<FlagResource>({
    ...restOpts(token),
    path: `/v1/flags/${encodeURIComponent(flagKey)}`,
  });
}

export async function updateFlag(
  token: string,
  flagKey: string,
  body: JsonObject,
): Promise<ApiResponse<FlagResource>> {
  return apiRequest<FlagResource>({
    ...restOpts(token),
    path: `/v1/flags/${encodeURIComponent(flagKey)}`,
    method: 'PATCH',
    body,
    params: { update_mask: Object.keys(body).join(',') },
  });
}

export async function archiveFlag(
  token: string,
  flagKey: string,
): Promise<ApiResponse<FlagResource>> {
  return apiRequest<FlagResource>({
    ...restOpts(token),
    path: `/v1/flags/${encodeURIComponent(flagKey)}:archive`,
    method: 'POST',
  });
}

export const FLAGS: ResourceType = {
  service: 'flags',
  collection: 'flags',
  idParam: 'flagId',
  listCommand: 'flags list',
  getCommand: (name) => `flags get ${shortName(name)}`,
};

const SEGMENTS: ResourceType = { service: 'flags', collection: 'segments' };

export function getFlagOperation(name: string): RestOperation {
  return getOperation(FLAGS, name);
}

/** Creates a flag with the given variants, or a boolean `enabled` schema with `disabled` and `enabled`. */
export function createFlagOperation(opts: {
  name: string;
  variants: string[];
  description?: string;
  client?: string;
}): RestOperation {
  const key = shortName(opts.name);
  const body = {
    schema: { schema: { enabled: { boolSchema: {} } } },
    variants:
      opts.variants.length > 0
        ? opts.variants.map((variant) => ({ name: variantResourceName(key, variant), value: {} }))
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
