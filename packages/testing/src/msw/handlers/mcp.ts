import { http, HttpResponse } from 'msw';
import { DOCS_MCP_URL, MCP_BASE_URL, MCP_SERVER_PATHS } from '@spotify-confidence/shared-kernel';
import { mcpResponse, type McpToolReply, type McpToolResult } from '../../internal/responses.js';

/** The Confidence MCP servers, plus `docs-site`: the docs site's own public server. */
type McpServerName = keyof typeof MCP_SERVER_PATHS | 'docs-site';

export type McpToolCall = {
  server: McpServerName;
  name: string;
  arguments: Record<string, unknown>;
};

const SERVER_URLS: Record<McpServerName, string> = {
  ...(Object.fromEntries(
    Object.entries(MCP_SERVER_PATHS).map(([name, path]) => [name, `${MCP_BASE_URL}${path}`]),
  ) as Record<keyof typeof MCP_SERVER_PATHS, string>),
  'docs-site': DOCS_MCP_URL,
};

const SERVER_NAMES = Object.keys(SERVER_URLS) as McpServerName[];

const queuedReplies: McpToolReply[] = [];
const recordedCalls: McpToolCall[] = [];

export function mcpServerUrl(name: McpServerName): string {
  return SERVER_URLS[name];
}

function answerToolCall(server: McpServerName, params: unknown): McpToolReply {
  const { name, arguments: args = {} } = params as Omit<McpToolCall, 'server'>;
  recordedCalls.push({ server, name, arguments: args });
  return queuedReplies.shift() ?? { result: mcpText('') };
}

export const mcpHandlers = SERVER_NAMES.flatMap((server) => [
  http.post(mcpServerUrl(server), async ({ request }) => {
    const body = await request.json().catch(() => null);
    const reply = mcpResponse(body, (params) => answerToolCall(server, params));
    return reply === null ? new HttpResponse(null, { status: 202 }) : HttpResponse.json(reply);
  }),
  http.get(mcpServerUrl(server), () => new HttpResponse(null, { status: 405 })),
]);

export function mcpText(text: string): McpToolResult {
  return { content: [{ type: 'text', text }] };
}

export function mcpJson(data: unknown): McpToolResult {
  return mcpText(JSON.stringify(data));
}

/** Queues results for the next MCP `tools/call` requests, in order. */
export function mcpToolReturns(...results: McpToolResult[]): void {
  queuedReplies.push(...results.map((result) => ({ result })));
}

/** Makes the next MCP `tools/call` request fail with a JSON-RPC error. */
export function mcpToolFails(message: string): void {
  queuedReplies.push({ error: message });
}

/** Every MCP `tools/call` request received since the last reset. */
export function mcpToolCalls(): readonly McpToolCall[] {
  return recordedCalls;
}

export function resetMcpTools(): void {
  queuedReplies.length = 0;
  recordedCalls.length = 0;
}

/** Makes the given MCP servers (default: all) fail with a network error. */
export function mcpUnreachable(servers: readonly McpServerName[] = SERVER_NAMES) {
  return servers.map((name) => http.post(mcpServerUrl(name), () => HttpResponse.error()));
}
