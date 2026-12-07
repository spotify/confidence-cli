import { getIntegration, hasSkills } from '@spotify-confidence/core';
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

  if (Object.values(statuses).some((s) => s === 'auth-expired')) {
    markFailed('MCP server auth expired. Run "confidence mcp auth" to re-authenticate.');
    return;
  }

  const token = await tryResolveAuth(argv.profile as string | undefined, {
    loginWhenNonInteractive: true,
  });
  if (!token) return;

  integration.launchChat({ userPrompt, cwd: projectDir, token });
}
