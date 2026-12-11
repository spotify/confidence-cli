import { getIntegration, hasSkills, type McpServerName } from '@spotify-confidence/core';
import { installMcpServers } from '@features/mcp/index.js';
import { markFailed } from '@output/index.js';
import { resolveProjectDir, tryResolveAuth } from '@utils/index.js';
import { resolveIde } from './resolve-ide.js';

export async function launchSkillChat(
  argv: Record<string, unknown>,
  userPrompt: string,
): Promise<void> {
  const ideId = await resolveIde(argv.ide as string | undefined);
  const projectDir = resolveProjectDir(argv);
  const integration = getIntegration(ideId);

  if (!integration.isCliInstalled()) {
    markFailed(
      `${integration.name} isn't installed: the "${integration.cliCommand}" command isn't on your PATH. Install it (${integration.cliInstallHint}), or pick another IDE with --ide.`,
    );
    return;
  }

  if (!hasSkills()) {
    markFailed(
      'Confidence skills not installed. Run "confidence plugin install" to install them or "confidence quickstart" to set up your project first.',
    );
    return;
  }

  const statuses = await integration.detectMcpStatuses(projectDir);
  if (Object.values(statuses).some((s) => s === 'not-installed')) {
    markFailed('MCP servers not installed. Run "confidence mcp install" to set them up.');
    return;
  }

  const outdated = (Object.keys(statuses) as McpServerName[]).filter(
    (name) => statuses[name] === 'needs-update',
  );
  if (outdated.length > 0 && !(await installMcpServers(ideId, projectDir, outdated))) return;

  const loggedIn = await tryResolveAuth(argv.profile as string | undefined, {
    loginWhenNonInteractive: true,
  });
  if (!loggedIn) return;

  integration.launchChat({ userPrompt, cwd: projectDir });
}
