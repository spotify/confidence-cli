import {
  mcpCallTool as mcpBase,
  apiRequest as apiBase,
  type ApiResponse,
} from '@spotify-confidence/core';
import { withDebug } from '@utils/debug.js';

export const mcpCallTool = withDebug(mcpBase, (_opts, toolName, _args?) => toolName);
export const apiRequest = withDebug(apiBase, (opts) => `${opts.method ?? 'GET'} ${opts.path}`);

/** Returns the data of a successful API call; throws the API error message otherwise. */
export function unwrapApiResult<T>(result: ApiResponse<T>): T {
  if (!result.ok) throw new Error(result.error.message);
  return result.data;
}
