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

  const profile = argv.profile as string | undefined;
  const loggedIn = await tryResolveAuth(profile, {
    loginWhenNonInteractive: true,
  });
  if (!loggedIn) return;

  if (profile) {
    userPrompt += `\nInclude --profile ${profile} in every Confidence CLI command.`;
  }
  integration.launchChat({ userPrompt, cwd: projectDir });
}
