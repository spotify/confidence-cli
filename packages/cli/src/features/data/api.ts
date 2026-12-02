import { extractRegion, type ApiResponse } from '@spotify-confidence/core';
import { apiRequest } from '@network/index.js';

export type DataRequest = {
  method: 'GET' | 'POST';
  path: string;
  params?: Record<string, string>;
  body?: unknown;
};

export function send<T = unknown>(
  token: string,
  request: DataRequest & { signal?: AbortSignal },
): Promise<ApiResponse<T>> {
  return apiRequest<T>({
    ...request,
    token,
    region: extractRegion(token),
    service: 'metrics',
    redirect: 'error',
  });
}
