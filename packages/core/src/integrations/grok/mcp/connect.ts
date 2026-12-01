import type { McpConnectOpts, McpDisconnectOpts } from '../../types.js';
import { getMcpServer, mcpServerHeaders } from '../../mcp/servers.js';
import { ensureTomlSection, patchHttpHeaders, removeTomlSection } from '../../mcp/toml.js';
import { globalConfigPath, projectConfigPath } from '../paths.js';

/** Writes the server into `~/.grok/config.toml` directly, the file `grok mcp add` writes. */
export function connectMcpServer(opts: McpConnectOpts): Promise<void> {
  const configPath = globalConfigPath();
  const { url } = getMcpServer(opts.serverName);

  removeTomlSection(configPath, opts.serverName);
  ensureTomlSection(opts.serverName, url, configPath);
  patchHttpHeaders({
    serverName: opts.serverName,
    headers: mcpServerHeaders(opts.serverName, opts.accessToken),
    configPath,
    headersKey: 'headers',
  });
  return Promise.resolve();
}

export function disconnectMcpServer(opts: McpDisconnectOpts): Promise<void> {
  removeTomlSection(projectConfigPath(opts.projectDir), opts.serverName);
  removeTomlSection(globalConfigPath(), opts.serverName);
  return Promise.resolve();
}
