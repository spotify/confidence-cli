import { parseBearerToken } from '../../../auth/bearer.js';
import { tryReadJsonFile } from '../../../system/json-file.js';
import {
  type McpServerName,
  type McpStatusMap,
  detectMcpStatuses as detectShared,
  onlyKnownServerNames,
} from '../../mcp/servers.js';
import { globalConfigPath } from '../paths.js';

type McpJsonConfig = {
  mcpServers?: Record<string, { headers?: Record<string, string> }>;
};

export function detectMcpStatuses(_projectDir: string): Promise<McpStatusMap> {
  const config = () => tryReadJsonFile<McpJsonConfig>(globalConfigPath());
  return detectShared({
    getRegisteredNames: () => onlyKnownServerNames(Object.keys(config()?.mcpServers ?? {})),
    getAuthToken: (name: McpServerName) =>
      parseBearerToken(config()?.mcpServers?.[name]?.headers?.['Authorization']),
  });
}
