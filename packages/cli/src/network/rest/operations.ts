import { apiFailure, type ApiResponse } from '@spotify-confidence/core';
import type { RestService } from '@spotify-confidence/shared-kernel';
import { send, type RestCall } from './api.js';
import { renderList, type Render } from './render.js';
import {
  checkHint,
  getRequest,
  getResource,
  listRequest,
  listField,
  listResources,
  qualify,
  readResource,
  type ListOptions,
  type Projection,
  type ResourceType,
} from './resources.js';

const LIST_COLUMNS = ['name', 'displayName', 'state'];

export type RestOperation = {
  request: RestCall;
  local?: Record<string, unknown>;
  render?: Render;
  confirm?: string;
  run: (token: string) => Promise<ApiResponse<unknown>>;
};

export async function sendOnce<T>(
  token: string,
  service: RestService,
  request: RestCall,
  options: { read: (data: unknown) => T; check: string },
): Promise<ApiResponse<T>> {
  try {
    const result = await send(token, service, request);
    if (result.ok) return { ok: true, data: options.read(result.data) };
    const rejected = result.status >= 400 && result.status < 500;
    return rejected ? result : unknownOutcome(result.error.message, options.check);
  } catch (err) {
    return unknownOutcome(
      err instanceof Error ? err.message : 'Unreadable response.',
      options.check,
    );
  }
}

function unknownOutcome(message: string, check: string): ApiResponse<never> {
  return apiFailure(
    `${message} The outcome is unknown and the request was not retried. ${check} before retrying.`,
  );
}

export function listOperation(
  type: ResourceType,
  options: ListOptions,
  project?: Projection,
): RestOperation {
  return {
    request: listRequest(type, options),
    render: renderList(listField(type), LIST_COLUMNS),
    ...(options.all ? { local: { all: true } } : {}),
    run: (token) => listResources(token, type, options, project),
  };
}

export function getOperation(
  type: ResourceType,
  name: string,
  project?: Projection,
): RestOperation {
  return {
    request: getRequest(name),
    run: (token) => getResource(token, type, name, { project }),
  };
}

export function createOperation(
  type: ResourceType,
  body: Record<string, unknown>,
  options: { id?: string; project?: Projection } = {},
): RestOperation {
  const { id, project = (resource) => resource } = options;
  if (id !== undefined && type.idParam === undefined) {
    throw new Error(`${type.collection} cannot be created with a chosen ID.`);
  }
  const request: RestCall = {
    method: 'POST',
    path: `/v1/${type.collection}`,
    body,
    ...(id !== undefined && type.idParam ? { params: { [type.idParam]: id } } : {}),
  };
  const expectedName = id === undefined ? undefined : qualify(type, id);
  return {
    request,
    run: (token) =>
      sendOnce(token, type.service, request, {
        read: (data) => project(readResource(type, data, expectedName)),
        check: checkHint(type, expectedName),
      }),
  };
}
