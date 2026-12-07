import { requireRecord, requireString, type ApiResponse } from '@spotify-confidence/core';
import type { RestService } from '@spotify-confidence/shared-kernel';
import { send, type RestCall } from './api.js';

export type Resource = Record<string, unknown> & { name: string };

export type ResourceType = {
  service: RestService;
  collection: string;
  /** Response field that holds a list page, when it differs from the collection (nested collections). */
  field?: string;
  /** Query parameter that sets the ID on create. */
  idParam?: string;
  /** CLI commands, without "confidence", that list the collection and show one resource. */
  listCommand?: string;
  getCommand?: (name: string) => string;
};

export type Projection = (resource: Resource) => Resource;

export type ListOptions = {
  pageSize?: number;
  pageToken?: string;
  all: boolean;
  params?: Record<string, string>;
};

const MAX_PAGES = 1000;

/** How to find out whether a request went through, pointing at the CLI command when there is one. */
export function checkHint(type: ResourceType, name?: string): string {
  if (name !== undefined && type.getCommand) return `Check "confidence ${type.getCommand(name)}"`;
  if (type.listCommand) return `Check "confidence ${type.listCommand}"`;
  return 'Check the Confidence app';
}
const identity: Projection = (resource) => resource;

export function pickKeys(
  record: Record<string, unknown>,
  keys: readonly string[],
): Record<string, unknown> {
  return Object.fromEntries(
    keys.filter((key) => record[key] !== undefined).map((key) => [key, record[key]]),
  );
}

export function listField(type: ResourceType): string {
  return type.field ?? type.collection;
}

export function qualify(type: ResourceType, id: string): string {
  return `${type.collection}/${id}`;
}

export function checkResourceName(name: string, type: ResourceType): void {
  const prefix = `${type.collection}/`;
  if (!name.startsWith(prefix) || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/u.test(name.slice(prefix.length))) {
    throw new Error(`Resource name must be ${type.collection}/<id> with a single valid ID.`);
  }
}

export function readResource(type: ResourceType, value: unknown, expectedName?: string): Resource {
  const label = `${type.collection} response`;
  const record = requireRecord(value, label);
  const name = requireString(record.name, `${label}.name`);
  if (expectedName !== undefined && name !== expectedName) {
    throw new Error(`${label}.name does not match the requested resource.`);
  }
  return { ...record, name };
}

export function listRequest(type: ResourceType, options: Omit<ListOptions, 'all'>): RestCall {
  const params: Record<string, string> = { ...options.params };
  if (options.pageSize !== undefined) params.pageSize = String(options.pageSize);
  if (options.pageToken !== undefined) params.pageToken = options.pageToken;
  return { method: 'GET', path: `/v1/${type.collection}`, params };
}

export function getRequest(name: string): RestCall {
  return { method: 'GET', path: `/v1/${name}` };
}

export async function listResources(
  token: string,
  type: ResourceType,
  options: ListOptions,
  project: Projection = identity,
): Promise<ApiResponse<Record<string, unknown>>> {
  const items: Resource[] = [];
  const seen = new Set<string>();
  let merged: Record<string, unknown> = {};
  let pageToken = options.pageToken;
  if (pageToken) seen.add(pageToken);

  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await send(token, type.service, listRequest(type, { ...options, pageToken }));
    if (!result.ok) return result;
    const { resources, nextPageToken, rest } = readPage(type, result.data);
    const shown = resources.map(project);
    if (!options.all) {
      return {
        ok: true,
        data: { ...rest, [listField(type)]: shown, ...(nextPageToken ? { nextPageToken } : {}) },
      };
    }

    items.push(...shown);
    merged = { ...merged, ...rest };
    if (!nextPageToken) return { ok: true, data: { ...merged, [listField(type)]: items } };
    if (seen.has(nextPageToken)) throw new Error('Pagination returned a repeated page token.');
    seen.add(nextPageToken);
    pageToken = nextPageToken;
  }
  throw new Error(`Pagination exceeded ${MAX_PAGES} pages. Narrow the request or list one page.`);
}

function readPage(type: ResourceType, value: unknown) {
  const label = `${type.collection} list response`;
  const field = listField(type);
  const { [field]: list, nextPageToken, ...rest } = requireRecord(value, label);
  // Protobuf JSON omits an empty repeated field.
  const raw = list ?? [];
  if (!Array.isArray(raw)) throw new Error(`${label}.${field} must be an array.`);
  if (nextPageToken !== undefined && typeof nextPageToken !== 'string') {
    throw new Error(`${label}.nextPageToken must be a string.`);
  }
  return { resources: raw.map((item) => readResource(type, item)), nextPageToken, rest };
}

export async function getResource(
  token: string,
  type: ResourceType,
  name: string,
  options: { signal?: AbortSignal; project?: Projection } = {},
): Promise<ApiResponse<Resource>> {
  const result = await send(token, type.service, { ...getRequest(name), signal: options.signal });
  if (!result.ok) return result;
  return { ok: true, data: (options.project ?? identity)(readResource(type, result.data, name)) };
}
