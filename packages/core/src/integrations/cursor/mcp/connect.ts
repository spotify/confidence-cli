import { execFile } from '../../../exec/exec.js';
import type { McpConnectOpts, McpDisconnectOpts } from '../../types.js';
import { getMcpServer, mcpServerHeaders } from '../../mcp/servers.js';
import { writeMcpEntry, removeMcpEntry } from './config.js';
import { writeCliPermission, removeCliPermission } from './permissions.js';
import { cliConfigPath, globalConfigPath } from '../paths.js';

export async function connectMcpServer(opts: McpConnectOpts): Promise<void> {
  const { type, url } = getMcpServer(opts.serverName);
  const entry = { type, url, headers: mcpServerHeaders(opts.serverName, opts.accessToken) };

  writeMcpEntry(globalConfigPath(), opts.serverName, entry);
  writeCliPermission(cliConfigPath(opts.projectDir), opts.serverName);

  try {
    await execFile('cursor', ['agent', 'mcp', 'enable', opts.serverName]);
  } catch {
    // Best effort: the server is installed once the config files above are written.
    // `enable` only pre-approves it, and fails when the `cursor` CLI is missing or
    // not logged in; Cursor then asks for approval on first use instead.
  }
}

export async function disconnectMcpServer(opts: McpDisconnectOpts): Promise<void> {
  removeMcpEntry(globalConfigPath(), opts.serverName);
  removeCliPermission(cliConfigPath(opts.projectDir), opts.serverName);
}
