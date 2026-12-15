import { isRecord, type ApiResponse } from '@spotify-confidence/core';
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
    throw new Error(`Credential ${name} has no client secret.`);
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

/** Sums a client's local-resolve rate over the last week, per SDK and version. */
export async function fetchSdkUsage(
  token: string,
  client: string,
): Promise<ApiResponse<SdkUsage[]>> {
  const result = await send(token, 'insights', {
    method: 'POST',
    path: '/v1/metrics:rangeQuery',
    body: {
      graph: 'GRAPH_TYPE_APOLLO_RESOLVED_FLAGS_BY_CLIENT',
      labelFilters: { client_id: client.slice('clients/'.length) },
      startTime: new Date(Date.now() - TELEMETRY_WINDOW_MS).toISOString(),
    },
  });
  if (!result.ok) return result;
  return { ok: true, data: readUsage(result.data) };
}

function readUsage(response: unknown): SdkUsage[] {
  const usage = new Map<string, SdkUsage>();
  const data = isRecord(response) ? response.data : undefined;
  const series = isRecord(data) && Array.isArray(data.result) ? data.result : [];
  for (const entry of series) {
    if (!isRecord(entry) || !isRecord(entry.metric) || !Array.isArray(entry.values)) continue;
    const { sdk_id: sdkId, sdk_version: version } = entry.metric;
    if (typeof sdkId !== 'string') continue;
    const row = { sdkId, ...(typeof version === 'string' && version ? { version } : {}) };
    const key = `${row.sdkId}@${row.version ?? ''}`;
    const seen = usage.get(key) ?? { ...row, rate: 0 };
    for (const sample of entry.values) {
      const value = isRecord(sample) ? Number(sample.value) : NaN;
      if (Number.isFinite(value)) seen.rate += value;
    }
    usage.set(key, seen);
  }
  return [...usage.values()];
}
