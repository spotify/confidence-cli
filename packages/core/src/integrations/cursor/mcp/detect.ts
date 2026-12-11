import { tryReadJsonFile } from '../../../system/json-file.js';
import { type McpStatusMap, mcpStatuses, onlyKnownServerNames } from '../../mcp/servers.js';
import { globalConfigPath } from '../paths.js';

type McpJsonConfig = {
  mcpServers?: Record<string, { headers?: Record<string, string> }>;
};

export function detectMcpStatuses(_projectDir: string): Promise<McpStatusMap> {
  const servers = tryReadJsonFile<McpJsonConfig>(globalConfigPath())?.mcpServers ?? {};
  return Promise.resolve(
    mcpStatuses({
      registeredNames: onlyKnownServerNames(Object.keys(servers)),
      headers: (name) => servers[name]?.headers,
    }),
  );
}
