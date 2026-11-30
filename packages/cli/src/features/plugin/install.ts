import type { IdeId, PluginScope } from '@spotify-confidence/shared-kernel';
import { getIntegration, installPlugin } from '@spotify-confidence/core';
import { withSpinner } from '@output/index.js';

export async function installPluginForIde(
  ideId: IdeId,
  projectDir: string,
  scope?: PluginScope,
): Promise<void> {
  const { name } = getIntegration(ideId);
  await withSpinner(
    `Installing Confidence plugin for ${name}…`,
    () => installPlugin(ideId, projectDir, scope),
    {
      succeed: `Confidence plugin installed for ${name}`,
    },
  );
}
