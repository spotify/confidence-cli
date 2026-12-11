import { existsSync, readFileSync } from 'node:fs';
import { type McpStatusMap, mcpStatuses, onlyKnownServerNames } from '../../mcp/servers.js';
import { listTomlSections, readHttpHeader } from './toml.js';
import { globalConfigPath, projectConfigPath } from '../paths.js';

function readConfig(path: string): string {
  return existsSync(path) ? readFileSync(path, 'utf-8') : '';
}

export function detectMcpStatuses(projectDir: string): Promise<McpStatusMap> {
  const configs = [readConfig(globalConfigPath()), readConfig(projectConfigPath(projectDir))];
  return Promise.resolve(
    mcpStatuses({
      registeredNames: onlyKnownServerNames(configs.flatMap(listTomlSections)),
      headers: (name) => {
        const authorization = configs
          .map((config) => readHttpHeader(config, name, 'Authorization'))
          .find(Boolean);
        return authorization ? { Authorization: authorization } : undefined;
      },
    }),
  );
}
