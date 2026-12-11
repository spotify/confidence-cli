import type { Argv } from 'yargs';
import { noop } from '@spotify-confidence/shared-kernel';
import {
  getIntegration,
  getMcpServers,
  type McpServerName,
  type McpServerStatus,
} from '@spotify-confidence/core';
import { print, extractFlags, message } from '@output/index.js';
import { resolveIde } from '@features/ide/index.js';
import { installMcpServers, uninstallMcpServers } from '@features/mcp/index.js';
import { dryRunGuard, resolveProjectDir, safely } from '@utils/index.js';
import { dirOption, ideOption } from './options.js';

const STATUS_LABELS: Record<McpServerStatus, string> = {
  installed: 'Installed',
  'needs-update': 'Uses an old token: run "confidence mcp install"',
  'not-installed': 'Not installed',
};

export const mcpCommand = {
  command: 'mcp <action>',
  describe: 'Manage Confidence MCP server connections',
  builder(yargs: Argv) {
    return yargs
      .option('dir', dirOption())
      .option('ide', ideOption('AI coding agent to configure'))
      .command(
        'install',
        'Install Confidence MCP servers for your AI coding agent',
        noop,
        safely(installCmd),
      )
      .command(
        'uninstall',
        'Remove Confidence MCP servers from your AI coding agent',
        noop,
        safely(uninstallCmd),
      )
      .command('status', 'Show MCP server connection status', noop, safely(statusCmd))
      .command('list', 'List available Confidence MCP servers', noop, listCmd)
      .command('auth', 'Show how to sign in to the MCP servers', noop, safely(authCmd))
      .demandCommand(1)
      .strict();
  },
  handler: noop,
};

function serverNames(): string[] {
  return getMcpServers().map((s) => s.name);
}

async function installCmd(argv: Record<string, unknown>): Promise<void> {
  const ide = await resolveIde(argv.ide as string | undefined);
  if (dryRunGuard(argv, { action: 'install', ide, servers: serverNames() })) return;
  await installMcpServers(ide, resolveProjectDir(argv));
}

async function uninstallCmd(argv: Record<string, unknown>): Promise<void> {
  const ide = await resolveIde(argv.ide as string | undefined);
  if (dryRunGuard(argv, { action: 'uninstall', ide, servers: serverNames() })) return;
  await uninstallMcpServers(ide, resolveProjectDir(argv));
}

async function statusCmd(argv: Record<string, unknown>): Promise<void> {
  const ide = await resolveIde(argv.ide as string | undefined);
  const statuses = await getIntegration(ide).detectMcpStatuses(resolveProjectDir(argv));

  print({
    data: Object.entries(statuses).map(([server, status]) => ({
      server,
      status: STATUS_LABELS[status] ?? status,
    })),
    columns: [
      { key: 'server', header: 'Server', width: 20 },
      { key: 'status', header: 'Status' },
    ],
    flags: extractFlags(argv),
  });
}

function listCmd(argv: Record<string, unknown>): void {
  print({
    data: getMcpServers().map((s) => ({ name: s.name, url: s.url })),
    columns: [
      { key: 'name', header: 'Server', width: 20 },
      { key: 'url', header: 'URL' },
    ],
    flags: extractFlags(argv),
  });
}

/**
 * Agents sign in to the MCP servers themselves, so this only replaces entries an older CLI
 * wrote with a fixed token and says how to sign in.
 */
async function authCmd(argv: Record<string, unknown>): Promise<void> {
  const ide = await resolveIde(argv.ide as string | undefined);
  if (dryRunGuard(argv, { action: 'auth', ide, servers: serverNames() })) return;
  const integration = getIntegration(ide);
  const projectDir = resolveProjectDir(argv);
  const statuses = await integration.detectMcpStatuses(projectDir);
  const outdated = (Object.keys(statuses) as McpServerName[]).filter(
    (name) => statuses[name] === 'needs-update',
  );
  if (outdated.length > 0) {
    await installMcpServers(ide, projectDir, outdated);
    return;
  }
  message(integration.mcpSignInHint);
}
