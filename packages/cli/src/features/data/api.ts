import { extractRegion, type ApiResponse } from '@spotify-confidence/core';
import { apiRequest } from '@network/index.js';

export type DataRequest = {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  params?: Record<string, string>;
  body?: unknown;
};

export type Service = 'metrics' | 'events';

export function send<T = unknown>(
  token: string,
  service: Service,
  request: DataRequest & { signal?: AbortSignal },
): Promise<ApiResponse<T>> {
  return apiRequest<T>({
    ...request,
    token,
    region: extractRegion(token),
    service,
    redirect: 'error',
  });
}
