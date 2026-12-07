import { regionalUrl, ENV_VARS } from '@spotify-confidence/shared-kernel';
import { bearerAuthorization } from '../auth/bearer.js';
import { userAgent } from '../system/client-info.js';
import { env } from '../system/env.js';
import { isRecord } from '../utils/guards.js';
import type { ApiResponse, ApiError, ApiFailure, ApiRequestOptions, Region } from './types.js';

export function resolveBaseUrl(service: string, region: Region): string {
  const override = env(ENV_VARS.apiBaseUrl);
  if (override) return override;
  return regionalUrl(service, region);
}

export async function apiRequest<T>(opts: ApiRequestOptions): Promise<ApiResponse<T>> {
  const { token, region, service, path, method = 'GET', body, params } = opts;
  const base = resolveBaseUrl(service, region);
  const url = new URL(path, base);

  if (params) {
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }
  }

  const headers: Record<string, string> = {
    Authorization: bearerAuthorization(token),
    'Content-Type': 'application/json',
    'User-Agent': userAgent(),
  };

  try {
    const timeout = AbortSignal.timeout(30_000);
    const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;
    const response = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal,
      redirect: opts.redirect,
    });

    let data: unknown;
    try {
      data = await response.json();
    } catch (err) {
      if (!(err instanceof SyntaxError)) throw err;
      return {
        ok: false,
        status: response.status,
        error: {
          code: response.status,
          message: response.ok
            ? 'Invalid JSON response from API.'
            : response.statusText || `HTTP ${response.status}`,
        },
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: parseApiError(data, response.status) ?? {
          code: response.status,
          message: response.statusText || `HTTP ${response.status}`,
        },
      };
    }

    return { ok: true, data: data as T };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: {
        code: 0,
        message: `Network error: ${err instanceof Error ? err.message : 'Request failed'}`,
      },
    };
  }
}

function parseApiError(data: unknown, status: number): ApiError | undefined {
  if (!isRecord(data) || typeof data.message !== 'string') return;

  return {
    code: typeof data.code === 'number' && Number.isFinite(data.code) ? data.code : status,
    message: data.message,
    ...('details' in data && Array.isArray(data.details) ? { details: data.details } : {}),
  };
}

export function apiFailure(message: string): ApiFailure {
  return { ok: false, status: 0, error: { code: 0, message } };
}
