import { bearerAuthorization } from '../../auth/bearer.js';
import type { McpConnectOpts } from '../types.js';

export function mcpServerHeaders(opts: McpConnectOpts): Record<string, string> {
  const headers: Record<string, string> = { ...opts.serverHeaders };
  if (opts.accessToken) {
    headers['Authorization'] = bearerAuthorization(opts.accessToken);
  }
  return headers;
}
