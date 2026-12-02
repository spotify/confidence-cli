import type { JsonObject } from '@spotify-confidence/shared-kernel';
import { extractRegion, type ApiResponse } from '@spotify-confidence/core';
import { apiRequest } from '@network/index.js';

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
