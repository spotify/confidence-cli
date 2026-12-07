import { Client } from '@modelcontextprotocol/sdk/client';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { CallToolResultSchema, type CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { bearerAuthorization } from '../auth/bearer.js';
import { getMcpServer } from '../integrations/mcp/servers.js';
import type { McpClientOptions } from './types.js';

export type { CallToolResult };

async function callTool(
  url: string,
  headers: Record<string, string>,
  toolName: string,
  args: Record<string, unknown> | undefined,
  clientVersion = '0.0.0',
): Promise<CallToolResult> {
  const client = new Client({ name: 'confidence-cli', version: clientVersion });
  // Only IDE plugin registrations carry the plugin consumer header; CLI calls stay unattributed.
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } }),
  );
  try {
    const result = await client.callTool({ name: toolName, arguments: args }, CallToolResultSchema);
    return result as CallToolResult;
  } finally {
    await client.close();
  }
}

/** Calls a tool on a Confidence MCP server as the logged-in user. */
export async function mcpCallTool(
  opts: McpClientOptions,
  toolName: string,
  args?: Record<string, unknown>,
): Promise<CallToolResult> {
  const headers = { Authorization: bearerAuthorization(opts.token) };
  return callTool(getMcpServer(opts.server).url, headers, toolName, args, opts.clientVersion);
}

/** Calls a tool on an MCP server that needs no login, such as the docs site's. */
export async function publicMcpCallTool(
  url: string,
  toolName: string,
  args?: Record<string, unknown>,
): Promise<CallToolResult> {
  return callTool(url, {}, toolName, args);
}

function readMcpText(result: CallToolResult): string {
  return unwrapPotentiallyJsonEncodedString(joinTextBlocks(result));
}

export function extractText(result: CallToolResult): string {
  const text = readMcpText(result);

  if (result.isError) {
    throw new Error(text || 'MCP tool call failed');
  }

  return text;
}

type TextBlock = Extract<CallToolResult['content'][number], { type: 'text' }>;

function joinTextBlocks(result: CallToolResult): string {
  return result.content
    .filter((c): c is TextBlock => c.type === 'text')
    .map((c) => c.text)
    .join('\n');
}

function unwrapPotentiallyJsonEncodedString(text: string): string {
  if (text.startsWith('"') && text.endsWith('"')) {
    try {
      return JSON.parse(text) as string;
    } catch {
      return text;
    }
  }
  return text;
}
