import { existsSync, readFileSync } from 'node:fs';
import type { McpServerName, McpStatusMap } from '../../mcp/servers.js';
import { onlyKnownServerNames } from '../../mcp/servers.js';
import { detectMcpStatuses as detectShared } from '../../mcp/servers.js';
import { listTomlSections, readHttpHeader } from '../../mcp/toml.js';
import { parseBearerToken } from '../../../auth/bearer.js';
import { globalConfigPath, projectConfigPath } from '../paths.js';

export function detectMcpStatuses(projectDir: string): Promise<McpStatusMap> {
  return detectShared({
    getRegisteredNames: () => getRegisteredMcpNames(projectDir),
    getAuthToken: (name) => getStoredAuthToken(name),
  });
}

function getRegisteredMcpNames(projectDir: string): string[] {
  const paths = [globalConfigPath(), projectConfigPath(projectDir)];

  const names = paths.flatMap((configPath) =>
    existsSync(configPath) ? listTomlSections(readFileSync(configPath, 'utf-8')) : [],
  );

  return onlyKnownServerNames(names);
}

function getStoredAuthToken(serverName: McpServerName): string | null {
  const configPath = globalConfigPath();
  if (!existsSync(configPath)) return null;
  return parseBearerToken(
    readHttpHeader(readFileSync(configPath, 'utf-8'), serverName, 'Authorization'),
  );
}
