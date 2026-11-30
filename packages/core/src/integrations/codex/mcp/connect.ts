import { execFile } from '../../../exec/exec.js';
import type { McpConnectOpts, McpDisconnectOpts } from '../../types.js';
import { getMcpServer, mcpServerHeaders } from '../../mcp/servers.js';
import { removeTomlSection, ensureTomlSection, patchHttpHeaders } from './toml.js';
import { globalConfigPath, projectConfigPath } from '../paths.js';

export async function connectMcpServer(opts: McpConnectOpts): Promise<void> {
  try {
    await execFile('codex', ['mcp', 'remove', opts.serverName]);
  } catch {
    // Server may not be registered yet; the subsequent `mcp add` is idempotent
  }

  const { url } = getMcpServer(opts.serverName);
  await execFile('codex', ['mcp', 'add', opts.serverName, '--url', url]);

  const configPath = globalConfigPath();
  ensureTomlSection(opts.serverName, url, configPath);
  patchHttpHeaders(
    opts.serverName,
    mcpServerHeaders(opts.serverName, opts.accessToken),
    configPath,
  );
}

export function disconnectMcpServer(opts: McpDisconnectOpts): Promise<void> {
  removeTomlSection(projectConfigPath(opts.projectDir), opts.serverName);
  removeTomlSection(globalConfigPath(), opts.serverName);
  return Promise.resolve();
}
