import { execFile } from '../../../exec/exec.js';
import type { McpConnectOpts, McpDisconnectOpts } from '../../types.js';
import { getMcpServer, mcpServerHeaders } from '../../mcp/servers.js';
import { removeTomlSection, ensureTomlSection, patchHttpHeaders } from '../../mcp/toml.js';
import { globalConfigPath, projectConfigPath } from '../paths.js';

export async function connectMcpServer(opts: McpConnectOpts): Promise<void> {
  const configPath = globalConfigPath();
  const { url } = getMcpServer(opts.serverName);

  // Start from a clean entry so stale headers from a previous connect never survive.
  removeTomlSection(configPath, opts.serverName);
  await execFile('codex', ['mcp', 'add', opts.serverName, '--url', url]);

  ensureTomlSection(opts.serverName, url, configPath);
  patchHttpHeaders({
    serverName: opts.serverName,
    headers: mcpServerHeaders(opts.serverName, opts.accessToken),
    configPath,
    headersKey: 'http_headers',
  });
}

export function disconnectMcpServer(opts: McpDisconnectOpts): Promise<void> {
  removeTomlSection(projectConfigPath(opts.projectDir), opts.serverName);
  removeTomlSection(globalConfigPath(), opts.serverName);
  return Promise.resolve();
}
