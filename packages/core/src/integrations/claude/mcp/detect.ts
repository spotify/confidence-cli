import { realpathSync } from 'node:fs';
import { normalize } from 'node:path';
import { parseBearerToken } from '../../../auth/bearer.js';
import { resolveGitRoot } from '../../../system/fs.js';
import { tryReadJsonFile } from '../../../system/json-file.js';
import {
  type McpServerName,
  type McpStatusMap,
  detectMcpStatuses as detectShared,
} from '../../mcp/servers.js';
import { onlyKnownServerNames } from '../../mcp/servers.js';
import { globalConfigPath } from '../paths.js';

type McpServerEntry = { headers?: Record<string, string> };
type ClaudeProjectConfig = { mcpServers?: Record<string, McpServerEntry> };
type ClaudeGlobalConfig = { projects?: Record<string, ClaudeProjectConfig> };

function normalizedProjects(config: ClaudeGlobalConfig): Record<string, ClaudeProjectConfig> {
  return Object.fromEntries(
    Object.entries(config.projects ?? {}).map(([rawKey, project]) => [normalize(rawKey), project]),
  );
}

function readProjectMcpServers(projectDir: string): Record<string, McpServerEntry> {
  const config = tryReadJsonFile<ClaudeGlobalConfig>(globalConfigPath());
  if (!config) return {};

  const projects = normalizedProjects(config);
  let resolved: string;
  try {
    resolved = realpathSync(projectDir);
  } catch {
    return {};
  }

  const byResolved = projects[resolved]?.mcpServers ?? projects[normalize(projectDir)]?.mcpServers;
  if (byResolved) return byResolved;

  const gitRoot = resolveGitRoot(resolved);
  return (gitRoot ? projects[gitRoot]?.mcpServers : undefined) ?? {};
}

function getLocalScopeMcpNames(projectDir: string): string[] {
  return onlyKnownServerNames(Object.keys(readProjectMcpServers(projectDir)));
}

function getLocalScopeAuthToken(projectDir: string, serverName: McpServerName): string | null {
  return parseBearerToken(
    readProjectMcpServers(projectDir)[serverName]?.headers?.['Authorization'],
  );
}

export function detectMcpStatuses(projectDir: string): Promise<McpStatusMap> {
  return detectShared({
    getRegisteredNames: () => getLocalScopeMcpNames(projectDir),
    getAuthToken: (name) => getLocalScopeAuthToken(projectDir, name),
  });
}
