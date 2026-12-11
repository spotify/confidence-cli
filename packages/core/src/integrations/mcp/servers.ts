import {
  ENV_VARS,
  MCP_BASE_URL as DEFAULT_MCP_BASE_URL,
  MCP_SERVER_PATHS,
} from '@spotify-confidence/shared-kernel';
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

/**
 * `installed`: registered without a token, so the coding agent signs in itself (OAuth) and
 * refreshes on its own. `needs-update`: registered by an older CLI with a fixed
 * `Authorization` header, which expires and turns off the agent's own sign-in.
 */
export type McpServerStatus = 'not-installed' | 'installed' | 'needs-update';
export type McpStatusMap = Record<McpServerName, McpServerStatus>;

export function allServersInstalled(statuses: Partial<Record<string, McpServerStatus>>): boolean {
  return MCP_SERVER_NAMES.every((name) => statuses[name] === 'installed');
}

/** The servers that have `status`, in `MCP_SERVER_NAMES` order. */
export function serversWithStatus(
  statuses: Partial<Record<string, McpServerStatus>>,
  status: McpServerStatus,
): McpServerName[] {
  return MCP_SERVER_NAMES.filter((name) => (statuses[name] ?? 'not-installed') === status);
}

/** A sign-in hint for IDEs whose CLI signs in to one MCP server per command. */
export function mcpLoginCommandsHint(cli: string): string {
  return `Run ${MCP_SERVER_NAMES.map((name) => `\`${cli} mcp login ${name}\``).join(' and ')}.`;
}

/** Builds the status map from what an agent's MCP config holds. */
export function mcpStatuses(config: {
  registeredNames: string[];
  headers: (name: McpServerName) => Readonly<Record<string, string>> | undefined;
}): McpStatusMap {
  return Object.fromEntries(
    MCP_SERVER_NAMES.map((name): [McpServerName, McpServerStatus] => {
      if (!config.registeredNames.includes(name)) return [name, 'not-installed'];
      const headers = config.headers(name) ?? {};
      const hasToken = Object.keys(headers).some((key) => key.toLowerCase() === 'authorization');
      return [name, hasToken ? 'needs-update' : 'installed'];
    }),
  ) as McpStatusMap;
}
