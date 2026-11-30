import {
  ENV_VARS,
  MCP_BASE_URL as DEFAULT_MCP_BASE_URL,
  MCP_SERVER_PATHS,
} from '@spotify-confidence/shared-kernel';
import { bearerAuthorization } from '../../auth/bearer.js';
import { isValidToken } from '../../auth/jwt.js';
import { env } from '../../system/env.js';

export type McpServerName = keyof typeof MCP_SERVER_PATHS;

export const MCP_SERVER_NAMES = Object.keys(MCP_SERVER_PATHS) as McpServerName[];

export type McpServer = {
  name: McpServerName;
  type: 'http';
  url: string;
  headers: Readonly<Record<string, string>>;
};

const SERVER_HEADERS = { 'x-confidence-mcp-consumer': 'plugin' } as const;

export function getMcpServer(name: McpServerName): McpServer {
  const baseUrl = env(ENV_VARS.mcpUrl, DEFAULT_MCP_BASE_URL);
  return {
    name,
    type: 'http',
    url: `${baseUrl}${MCP_SERVER_PATHS[name]}`,
    headers: SERVER_HEADERS,
  };
}

export function onlyKnownServerNames(names: string[]): McpServerName[] {
  return MCP_SERVER_NAMES.filter((name) => names.includes(name));
}

export function getMcpServers(): McpServer[] {
  return MCP_SERVER_NAMES.map(getMcpServer);
}

/** The server's static headers plus `Authorization` when a token is given. */
export function mcpServerHeaders(
  name: McpServerName,
  accessToken?: string | null,
): Record<string, string> {
  const headers: Record<string, string> = { ...getMcpServer(name).headers };
  if (accessToken) headers['Authorization'] = bearerAuthorization(accessToken);
  return headers;
}

export type McpServerStatus = 'not-installed' | 'installed' | 'auth-expired' | 'connected';
export type McpStatusMap = Record<McpServerName, McpServerStatus>;

export function allServersConnected(statuses: Record<string, McpServerStatus>): boolean {
  return Object.values(statuses).every((s) => s === 'connected');
}

export async function detectMcpStatuses(deps: {
  getRegisteredNames: () => string[];
  getAuthToken: (name: McpServerName) => string | null;
}): Promise<McpStatusMap> {
  const registered = deps.getRegisteredNames();

  const statuses = await Promise.all(
    MCP_SERVER_NAMES.map(async (name): Promise<[McpServerName, McpServerStatus]> => {
      if (!registered.includes(name)) {
        return [name, 'not-installed'];
      }

      const authToken = deps.getAuthToken(name);
      const status = await verifyMcpServer(name, { authToken });
      return [name, status];
    }),
  );

  return Object.fromEntries(statuses) as McpStatusMap;
}

export type McpVerifyOpts = {
  authToken?: string | null;
};

export async function verifyMcpServer(
  serverName: McpServerName,
  opts?: McpVerifyOpts,
): Promise<McpServerStatus> {
  if (opts?.authToken) {
    if (!isValidToken(opts.authToken)) return 'auth-expired';
  }

  try {
    const { status } = await fetch(getMcpServer(serverName).url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...mcpServerHeaders(serverName, opts?.authToken),
      },
      body: '{}',
      signal: AbortSignal.timeout(5000),
    });

    return status === 401 || status === 403 ? 'auth-expired' : 'connected';
  } catch {
    return 'installed';
  }
}
