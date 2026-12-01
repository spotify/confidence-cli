import { existsSync, readFileSync } from 'node:fs';
import { parseBearerToken } from '../../auth/bearer.js';
import type { McpConnectOpts, McpDisconnectOpts } from '../types.js';
import {
  type McpServerName,
  type McpStatusMap,
  detectMcpStatuses as detectShared,
  getMcpServer,
  mcpServerHeaders,
  onlyKnownServerNames,
} from './servers.js';
import {
  ensureTomlSection,
  listTomlSections,
  patchHttpHeaders,
  readHttpHeader,
  removeTomlSection,
} from './toml.js';

/** Where an agent keeps `[mcp_servers.<name>]` tables in TOML (Codex, Grok Build). */
export type TomlMcpConfig = {
  globalConfigPath: () => string;
  projectConfigPath: (projectDir: string) => string;
  /** The key holding a server's headers table: `http_headers` (Codex) or `headers` (Grok Build). */
  headersKey: string;
};

/** MCP server registration for agents that keep their servers in a TOML config. */
export function tomlMcpStore(config: TomlMcpConfig) {
  function read(path: string): string | null {
    return existsSync(path) ? readFileSync(path, 'utf-8') : null;
  }

  function registeredNames(projectDir: string): string[] {
    const paths = [config.globalConfigPath(), config.projectConfigPath(projectDir)];
    return onlyKnownServerNames(paths.flatMap((path) => listTomlSections(read(path) ?? '')));
  }

  function storedToken(serverName: McpServerName): string | null {
    const content = read(config.globalConfigPath());
    return content
      ? parseBearerToken(
          readHttpHeader({
            content,
            serverName,
            headersKey: config.headersKey,
            header: 'Authorization',
          }),
        )
      : null;
  }

  return {
    detect(projectDir: string): Promise<McpStatusMap> {
      return detectShared({
        getRegisteredNames: () => registeredNames(projectDir),
        getAuthToken: storedToken,
      });
    },

    /**
     * Rewrites the server's entry from scratch, so stale headers from a previous connect never
     * survive. `register` runs in between, for agents whose own CLI must add the server first.
     */
    async connect(opts: McpConnectOpts, register?: (url: string) => Promise<void>): Promise<void> {
      const configPath = config.globalConfigPath();
      const { url } = getMcpServer(opts.serverName);

      removeTomlSection(configPath, opts.serverName);
      await register?.(url);
      ensureTomlSection(opts.serverName, url, configPath);
      patchHttpHeaders({
        serverName: opts.serverName,
        headers: mcpServerHeaders(opts.serverName, opts.accessToken),
        configPath,
        headersKey: config.headersKey,
      });
    },

    disconnect(opts: McpDisconnectOpts): Promise<void> {
      removeTomlSection(config.projectConfigPath(opts.projectDir), opts.serverName);
      removeTomlSection(config.globalConfigPath(), opts.serverName);
      return Promise.resolve();
    },
  };
}
