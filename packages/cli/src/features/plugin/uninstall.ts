import type { IdeId, PluginScope } from '@spotify-confidence/shared-kernel';
import { getIntegration, uninstallPlugin } from '@spotify-confidence/core';
import { withSpinner } from '@output/index.js';

export async function uninstallPluginForIde(
  ideId: IdeId,
  projectDir: string,
  scope?: PluginScope,
): Promise<void> {
  const { name } = getIntegration(ideId);
  await withSpinner(
    `Uninstalling Confidence plugin from ${name}…`,
    () => uninstallPlugin(ideId, projectDir, scope),
    {
      succeed: `Confidence plugin removed from ${name}`,
    },
  );
}
