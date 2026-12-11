import ora from 'ora';
import type { IdeId } from '@spotify-confidence/shared-kernel';
import {
  getIntegration,
  getMcpServers,
  type McpServerName,
  type McpStatusMap,
  serversWithStatus,
} from '@spotify-confidence/core';
import { message } from '@output/index.js';
import { reportResults } from './report-results.js';

/**
 * Registers the MCP servers without a token: each coding agent signs in to them itself
 * (OAuth), keeps the token and refreshes it, so nothing here needs a Confidence login.
 * Reinstalling also replaces entries an older CLI wrote with a fixed token.
 */
export async function installMcpServers(
  ideId: IdeId,
  projectDir: string,
  names: McpServerName[] = getMcpServers().map((s) => s.name),
): Promise<boolean> {
  const integration = getIntegration(ideId);
  const servers = getMcpServers().filter((s) => names.includes(s.name));
  const spinner = ora(`Installing MCP servers for ${integration.name}...`).start();
  const failed: string[] = [];

  for (const server of servers) {
    spinner.text = `Installing ${server.name}...`;
    try {
      await integration.connectMcpServer({ serverName: server.name, projectDir });
    } catch (err) {
      failed.push(`${server.name}: ${(err as Error).message}`);
    }
  }

  reportResults({
    spinner,
    servers,
    failed,
    action: 'install',
    success: `MCP servers installed for ${integration.name}`,
  });
  if (failed.length < servers.length) {
    message(`To sign in: ${integration.mcpSignInHint}`);
  }
  return failed.length === 0;
}

/** Reinstalls only the servers an older CLI registered with a fixed token. False on failure. */
export async function updateOutdatedMcpServers(
  ideId: IdeId,
  projectDir: string,
  statuses: McpStatusMap,
): Promise<boolean> {
  const outdated = serversWithStatus(statuses, 'needs-update');
  return outdated.length === 0 || installMcpServers(ideId, projectDir, outdated);
}
