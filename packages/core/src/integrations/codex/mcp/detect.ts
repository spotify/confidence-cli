import { readFileSync } from 'node:fs';
import type { McpServerName, McpStatusMap } from '../../mcp/servers.js';
import { detectMcpStatuses as detectShared } from '../../mcp/servers.js';
import { onlyKnownServerNames } from '../../mcp/config.js';
import { findTomlSection } from './toml.js';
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

  const names = paths.flatMap((configPath) => {
    try {
      const content = readFileSync(configPath, 'utf-8');
      const matches = [...content.matchAll(/\[mcp_servers\.([^\]]+)\]/g)].map((m) => m[1]);
      return matches;
    } catch {
      return [];
    }
  });

  return onlyKnownServerNames(names);
}

function getStoredAuthToken(serverName: McpServerName): string | null {
  try {
    const section = findTomlSection(readFileSync(globalConfigPath(), 'utf-8'), serverName);
    const match = section?.body.match(/"Authorization"\s*=\s*"([^"]+)"/);
    return parseBearerToken(match?.[1]);
  } catch {
    return null;
  }
}
