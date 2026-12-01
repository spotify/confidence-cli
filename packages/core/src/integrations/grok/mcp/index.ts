import { execFile } from '../../../exec/exec.js';
import { parseBearerToken } from '../../../auth/bearer.js';
import type { McpConnectOpts, McpDisconnectOpts } from '../../types.js';
import {
  type McpServerName,
  type McpStatusMap,
  detectMcpStatuses as detectShared,
  getMcpServer,
  mcpServerHeaders,
  onlyKnownServerNames,
} from '../../mcp/servers.js';
import { parseJson } from '../../utils.js';
import { GROK_CLI } from '../cli.js';

type GrokMcpServer = { name: string; headers?: Record<string, string> };

/** Servers from the user and project configs; plugin-provided ones are not listed. */
async function listServers(projectDir: string): Promise<GrokMcpServer[]> {
  const { stdout } = await execFile(GROK_CLI, ['mcp', 'list', '--json'], { cwd: projectDir });
  return parseJson<GrokMcpServer[]>(stdout) ?? [];
}

export async function detectMcpStatuses(projectDir: string): Promise<McpStatusMap> {
  const servers = await listServers(projectDir);
  return detectShared({
    getRegisteredNames: () => onlyKnownServerNames(servers.map((s) => s.name)),
    getAuthToken: (name: McpServerName) =>
      parseBearerToken(servers.find((s) => s.name === name)?.headers?.['Authorization']),
  });
}

/** `grok mcp add` replaces an existing entry, headers included. */
export async function connectMcpServer(opts: McpConnectOpts): Promise<void> {
  const headers = Object.entries(mcpServerHeaders(opts.serverName, opts.accessToken)).flatMap(
    ([key, value]) => ['--header', `${key}: ${value}`],
  );
  await execFile(GROK_CLI, [
    'mcp',
    'add',
    '--transport',
    'http',
    '--scope',
    'user',
    opts.serverName,
    getMcpServer(opts.serverName).url,
    ...headers,
  ]);
}

export async function disconnectMcpServer(opts: McpDisconnectOpts): Promise<void> {
  const servers = await listServers(opts.projectDir);
  // `grok mcp remove` fails for a server that isn't configured.
  if (servers.some((s) => s.name === opts.serverName)) {
    await execFile(GROK_CLI, ['mcp', 'remove', opts.serverName], { cwd: opts.projectDir });
  }
}
