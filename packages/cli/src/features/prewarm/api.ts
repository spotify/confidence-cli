import { apiFailure, isRecord, type ApiResponse } from '@spotify-confidence/core';
import { credentialsOf } from '@features/iam/index.js';
import { getResource, listResources, send } from '@network/rest/index.js';
import type { SdkUsage } from './plan.js';

const TELEMETRY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const CREDENTIAL_NAME = /^(clients\/[^/]+)\/clientCredentials\/[^/]+$/u;

export type Credential = { name: string; client: string; secret: string };

/** Returns the client part of `clients/<id>/clientCredentials/<id>`, or throws. */
export function clientOf(credential: string): string {
  const match = CREDENTIAL_NAME.exec(credential);
  if (!match) {
    throw new Error(
      `Invalid credential name "${credential}". Expected clients/<id>/clientCredentials/<id>; ` +
        'run "confidence clients credentials list --client <client>" to find it.',
    );
  }
  return match[1];
}

export async function getCredential(token: string, name: string): Promise<ApiResponse<Credential>> {
  const client = clientOf(name);
  const result = await getResource(token, credentialsOf(client), name);
  if (!result.ok) return result;
  const clientSecret = result.data.clientSecret;
  if (!isRecord(clientSecret) || typeof clientSecret.secret !== 'string') {
    return apiFailure(`Credential ${name} has no client secret.`);
  }
  return { ok: true, data: { name, client, secret: clientSecret.secret } };
}

export async function countCredentials(
  token: string,
  client: string,
): Promise<ApiResponse<number>> {
  const type = credentialsOf(client);
  const result = await listResources(token, type, { all: true });
  if (!result.ok) return result;
  const list = result.data.clientCredentials;
  return { ok: true, data: Array.isArray(list) ? list.length : 0 };
}

// Insights has no public REST host; the web and mobile apps call it through GraphQL too.
const RANGE_QUERY = `
  mutation RangeQuery($graph: InsightsV1GraphType!, $startTime: String) {
    rangeQuery(graph: $graph, startTime: $startTime) {
      ... on InsightsV1QueryResponse {
        data { result { metric { key value } values { timestamp value } } }
      }
      ... on Error { message }
    }
  }
`;

/** Sums a client's local-resolve rate over the last week, per SDK and version. */
export async function fetchSdkUsage(
  token: string,
  client: string,
): Promise<ApiResponse<SdkUsage[]>> {
  const result = await send(token, 'graphql', {
    method: 'POST',
    path: '/graphql',
    body: {
      query: RANGE_QUERY,
      variables: {
        graph: 'GRAPH_TYPE_APOLLO_RESOLVED_FLAGS_BY_CLIENT',
        startTime: new Date(Date.now() - TELEMETRY_WINDOW_MS).toISOString(),
      },
    },
  });
  if (!result.ok) return result;
  const rangeQuery =
    isRecord(result.data) && isRecord(result.data.data) ? result.data.data.rangeQuery : undefined;
  if (!isRecord(rangeQuery) || !isRecord(rangeQuery.data)) {
    const message =
      isRecord(rangeQuery) && typeof rangeQuery.message === 'string'
        ? rangeQuery.message
        : graphqlError(result.data);
    return apiFailure(`Could not read resolve telemetry: ${message}`);
  }
  return { ok: true, data: readUsage(rangeQuery.data, client.slice('clients/'.length)) };
}

function graphqlError(response: unknown): string {
  const errors = isRecord(response) && Array.isArray(response.errors) ? response.errors : [];
  const first: unknown = errors[0];
  return isRecord(first) && typeof first.message === 'string'
    ? first.message
    : 'unexpected response';
}

function labels(metric: unknown): Record<string, string> {
  const entries = Array.isArray(metric) ? metric : [];
  return Object.fromEntries(
    entries
      .filter(isRecord)
      .filter((e) => typeof e.key === 'string' && typeof e.value === 'string')
      .map((e) => [e.key, e.value]),
  );
}

/**
 * Keeps the series of one client. The query is account-wide because the `client_id` label
 * holds either `clients/<id>` or `<id>`, so the client is matched on its last name segment.
 */
function readUsage(data: Record<string, unknown>, clientId: string): SdkUsage[] {
  const usage = new Map<string, SdkUsage>();
  const series = Array.isArray(data.result) ? data.result : [];
  for (const entry of series) {
    if (!isRecord(entry) || !Array.isArray(entry.values)) continue;
    const { client_id: client, sdk_id: sdkId, sdk_version: version } = labels(entry.metric);
    if (!sdkId || client?.split('/').at(-1) !== clientId) continue;
    const row = { sdkId, ...(version ? { version } : {}) };
    const key = `${row.sdkId}@${row.version ?? ''}`;
    const seen = usage.get(key) ?? { ...row, rate: 0 };
    for (const sample of entry.values) {
      const value = isRecord(sample) ? Number(sample.value) : NaN;
      if (Number.isFinite(value)) seen.rate += value;
    }
    usage.set(key, seen);
  }
  // A series that resolved nothing in the window says nothing about what the client runs.
  return [...usage.values()].filter((row) => row.rate > 0);
}
