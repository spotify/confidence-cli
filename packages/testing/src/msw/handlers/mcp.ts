import { http, HttpResponse } from 'msw';
import { MCP_BASE_URL, MCP_SERVER_PATHS } from '@spotify-confidence/shared-kernel';

type McpServerName = keyof typeof MCP_SERVER_PATHS;

const SERVER_NAMES = Object.keys(MCP_SERVER_PATHS) as McpServerName[];

export function mcpServerUrl(name: McpServerName): string {
  return `${MCP_BASE_URL}${MCP_SERVER_PATHS[name]}`;
}

export const mcpHandlers = SERVER_NAMES.map((name) =>
  http.post(mcpServerUrl(name), () => HttpResponse.json({ status: 'ok' })),
);

/** Makes the given MCP servers (default: all) fail with a network error. */
export function mcpUnreachable(servers: readonly McpServerName[] = SERVER_NAMES) {
  return servers.map((name) => http.post(mcpServerUrl(name), () => HttpResponse.error()));
}
