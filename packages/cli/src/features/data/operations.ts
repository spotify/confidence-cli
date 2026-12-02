import { apiFailure, type ApiResponse } from '@spotify-confidence/core';
import { send, type DataRequest } from './api.js';
import {
  getRequest,
  getResource,
  listRequest,
  listResources,
  qualify,
  readResource,
  type CreatableType,
  type ListOptions,
  type Projection,
  type ResourceType,
} from './resources.js';

export type DataOperation = {
  request: DataRequest;
  local?: Record<string, unknown>;
  list?: string;
  run: (token: string) => Promise<ApiResponse<unknown>>;
};

export async function sendOnce<T>(
  token: string,
  request: DataRequest,
  options: { read: (data: unknown) => T; check: string },
): Promise<ApiResponse<T>> {
  try {
    const result = await send(token, request);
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
): DataOperation {
  return {
    request: listRequest(type, options),
    list: type.collection,
    ...(options.all ? { local: { all: true } } : {}),
    run: (token) => listResources(token, type, options, project),
  };
}

export function getOperation(
  type: ResourceType,
  name: string,
  project?: Projection,
): DataOperation {
  return {
    request: getRequest(name),
    run: (token) => getResource(token, type, name, { project }),
  };
}

export function createOperation(
  type: CreatableType,
  body: Record<string, unknown>,
  id?: string,
): DataOperation {
  const params = id === undefined ? undefined : { [type.idParam]: id };
  const request: DataRequest = {
    method: 'POST',
    path: `/v1/${type.collection}`,
    body,
    ...(params ? { params } : {}),
  };
  const expectedName = id === undefined ? undefined : qualify(type, id);
  const check =
    expectedName === undefined
      ? `Check "confidence ${type.command} list"`
      : `Check "confidence ${type.command} get --name ${expectedName}"`;
  return {
    request,
    run: (token) =>
      sendOnce(token, request, { read: (data) => readResource(type, data, expectedName), check }),
  };
}
