import { TEST_REFRESH_TOKEN } from './config-files.js';

/** Response bodies shared by the MSW handlers and the e2e mock server. */

export function tokenBody(accessToken: string, refreshToken = TEST_REFRESH_TOKEN) {
  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    token_type: 'Bearer',
    expires_in: 86400,
  };
}

export const TELEMETRY_KEY_BODY = { clientSecret: 'test-telemetry-key' };

export function skillMarkdown(skill: string): string {
  return `# ${skill}\nTest skill content`;
}

export type McpToolResult = {
  content: { type: 'text'; text: string }[];
  isError?: boolean;
};

export type McpToolReply = { result: McpToolResult } | { error: string };

type JsonRpcRequest = { jsonrpc: '2.0'; id?: string | number; method: string; params?: unknown };

const MCP_PROTOCOL_VERSION = '2025-06-18';

function isJsonRpcRequest(body: unknown): body is JsonRpcRequest {
  return typeof body === 'object' && body !== null && 'jsonrpc' in body && 'method' in body;
}

function initializeResult(params: unknown) {
  const requested = (params as { protocolVersion?: string } | undefined)?.protocolVersion;
  return {
    protocolVersion: requested ?? MCP_PROTOCOL_VERSION,
    capabilities: { tools: {} },
    serverInfo: { name: 'confidence-mock', version: '0.0.0' },
  };
}

/**
 * Answers a POST to an MCP server URL. JSON-RPC requests get a JSON-RPC reply
 * (`tools/call` is delegated to `onToolCall`), notifications get `null` (send 202),
 * and anything else — such as the reachability probe — gets `{ status: 'ok' }`.
 */
export function mcpResponse(body: unknown, onToolCall: (params: unknown) => McpToolReply) {
  if (!isJsonRpcRequest(body)) return { status: 'ok' };
  if (body.id === undefined) return null;

  const envelope = { jsonrpc: '2.0' as const, id: body.id };
  switch (body.method) {
    case 'initialize':
      return { ...envelope, result: initializeResult(body.params) };
    case 'tools/call': {
      const reply = onToolCall(body.params);
      if ('error' in reply) return { ...envelope, error: { code: -32603, message: reply.error } };
      return { ...envelope, result: reply.result };
    }
    default:
      return { ...envelope, result: {} };
  }
}
