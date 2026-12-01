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
import { GROK_CLI, userConfigPath } from '../cli.js';
import { writeServer } from './config.js';

type GrokMcpServer = { name: string; scope?: string; headers?: Record<string, string> };

async function listServers(projectDir: string): Promise<GrokMcpServer[]> {
  const { stdout } = await execFile(GROK_CLI, ['mcp', 'list', '--json'], { cwd: projectDir });
  return parseJson<GrokMcpServer[]>(stdout) ?? [];
}

/** The user-scope servers: the scope connect writes to. */
async function userServers(projectDir: string): Promise<GrokMcpServer[]> {
  return (await listServers(projectDir)).filter((s) => s.scope === 'user');
}

export async function detectMcpStatuses(projectDir: string): Promise<McpStatusMap> {
  const servers = await userServers(projectDir);
  return detectShared({
    getRegisteredNames: () => onlyKnownServerNames(servers.map((s) => s.name)),
    getAuthToken: (name: McpServerName) =>
      parseBearerToken(servers.find((s) => s.name === name)?.headers?.['Authorization']),
  });
}

export async function connectMcpServer(opts: McpConnectOpts): Promise<void> {
  // A project-scope entry with the same name outranks the user scope, so it would shadow ours.
  const shadowed = (await listServers(opts.projectDir)).some(
    (s) => s.name === opts.serverName && s.scope === 'project',
  );
  if (shadowed) {
    await execFile(GROK_CLI, ['mcp', 'remove', '--scope', 'project', opts.serverName], {
      cwd: opts.projectDir,
    });
  }

  writeServer({
    configPath: userConfigPath(),
    serverName: opts.serverName,
    url: getMcpServer(opts.serverName).url,
    headers: mcpServerHeaders(opts.serverName, opts.accessToken),
  });
}

export async function disconnectMcpServer(opts: McpDisconnectOpts): Promise<void> {
  const servers = await userServers(opts.projectDir);
  // `grok mcp remove` fails for a server that isn't configured.
  if (servers.some((s) => s.name === opts.serverName)) {
    await execFile(GROK_CLI, ['mcp', 'remove', '--scope', 'user', opts.serverName]);
  }
}
