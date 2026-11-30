import type { IdeId, PluginScope } from '@spotify-confidence/shared-kernel';
import { getIntegration, updatePlugin } from '@spotify-confidence/core';
import { withSpinner } from '@output/index.js';

export async function updatePluginForIde(
  ideId: IdeId,
  projectDir: string,
  scope?: PluginScope,
): Promise<void> {
  const { name } = getIntegration(ideId);
  await withSpinner(
    `Updating Confidence plugin for ${name}…`,
    () => updatePlugin(ideId, projectDir, scope),
    {
      succeed: `Confidence plugin updated for ${name}`,
    },
  );
}
