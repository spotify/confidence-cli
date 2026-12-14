import { existsSync, readFileSync } from 'node:fs';
import { execFile } from '../../../exec/exec.js';
import type { McpConnectOpts, McpDisconnectOpts } from '../../types.js';
import { getMcpServer } from '../../mcp/servers.js';
import { removeTomlSection, ensureTomlSection, patchHttpHeaders, readHttpHeader } from './toml.js';
import { globalConfigPath, projectConfigPath } from '../paths.js';

export async function connectMcpServer(opts: McpConnectOpts): Promise<void> {
  const configPath = globalConfigPath();
  const { url, headers } = getMcpServer(opts.serverName);

  // Start from a clean entry so stale headers from a previous connect never survive.
  removeTomlSection(configPath, opts.serverName);
  await execFile('codex', ['mcp', 'add', opts.serverName, '--url', url]);

  ensureTomlSection(opts.serverName, url, configPath);
  patchHttpHeaders(opts.serverName, headers, configPath);

  // A project entry can override the new global registration.
  const projectPath = projectConfigPath(opts.projectDir);
  if (
    existsSync(projectPath) &&
    readHttpHeader(readFileSync(projectPath, 'utf-8'), opts.serverName, 'Authorization')
  ) {
    patchHttpHeaders(opts.serverName, headers, projectPath);
  }
}

export function disconnectMcpServer(opts: McpDisconnectOpts): Promise<void> {
  removeTomlSection(projectConfigPath(opts.projectDir), opts.serverName);
  removeTomlSection(globalConfigPath(), opts.serverName);
  return Promise.resolve();
}
