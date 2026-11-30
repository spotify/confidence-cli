import { http, HttpResponse } from 'msw';
import { MCP_BASE_URL } from '@spotify-confidence/shared-kernel';

const MCP_SERVERS = ['flags', 'docs'] as const;

type McpServer = (typeof MCP_SERVERS)[number];

export const mcpHandlers = MCP_SERVERS.map((name) =>
  http.post(`${MCP_BASE_URL}/mcp/${name}`, () => HttpResponse.json({ status: 'ok' })),
);

/** Makes the given MCP servers (default: all) fail with a network error. */
export function mcpUnreachable(servers: readonly McpServer[] = MCP_SERVERS) {
  return servers.map((name) =>
    http.post(`${MCP_BASE_URL}/mcp/${name}`, () => HttpResponse.error()),
  );
}
