import { readClaims, type ApiResponse } from '@spotify-confidence/core';
import type { RestService } from '@spotify-confidence/shared-kernel';
import { apiRequest } from '../client.js';

export type RestCall = {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  params?: Record<string, string>;
  body?: unknown;
};

export function send<T = unknown>(
  token: string,
  service: RestService,
  request: RestCall & { signal?: AbortSignal },
): Promise<ApiResponse<T>> {
  return apiRequest<T>({
    ...request,
    token,
    region: readClaims(token).region,
    service,
    redirect: 'error',
  });
}
