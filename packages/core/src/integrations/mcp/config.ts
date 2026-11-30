import { parseBearerToken } from '../../auth/bearer.js';
import { readJsonConfig } from '../json-config.js';
import { MCP_SERVERS, type McpServerName } from './servers.js';

type McpJsonConfig = {
  mcpServers?: Record<string, { headers?: Record<string, string> }>;
};

export function onlyKnownServerNames(names: string[]): McpServerName[] {
  const known = Object.keys(MCP_SERVERS) as McpServerName[];
  return known.filter((name) => names.includes(name));
}

export function getRegisteredMcpNames(configPath: string): McpServerName[] {
  const config = readJsonConfig<McpJsonConfig>(configPath);
  if (!config) return [];

  return onlyKnownServerNames(Object.keys(config.mcpServers ?? {}));
}

export function getStoredAuthToken(configPath: string, serverName: McpServerName): string | null {
  const config = readJsonConfig<McpJsonConfig>(configPath);
  return parseBearerToken(config?.mcpServers?.[serverName]?.headers?.['Authorization']);
}
