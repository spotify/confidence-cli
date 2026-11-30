import type { IdeId, PluginScope } from '@spotify-confidence/shared-kernel';
import {
  getIntegration,
  installPlugin,
  uninstallPlugin,
  updatePlugin,
} from '@spotify-confidence/core';
import { withSpinner } from '@output/index.js';

export type PluginAction = 'install' | 'update' | 'uninstall';

const ACTIONS = {
  install: {
    run: installPlugin,
    progress: (ide: string) => `Installing Confidence plugin for ${ide}…`,
    done: (ide: string) => `Confidence plugin installed for ${ide}`,
  },
  update: {
    run: updatePlugin,
    progress: (ide: string) => `Updating Confidence plugin for ${ide}…`,
    done: (ide: string) => `Confidence plugin updated for ${ide}`,
  },
  uninstall: {
    run: uninstallPlugin,
    progress: (ide: string) => `Uninstalling Confidence plugin from ${ide}…`,
    done: (ide: string) => `Confidence plugin removed from ${ide}`,
  },
} satisfies Record<PluginAction, unknown>;

export async function runPluginAction(opts: {
  action: PluginAction;
  ideId: IdeId;
  projectDir: string;
  scope?: PluginScope;
}): Promise<void> {
  const { name } = getIntegration(opts.ideId);
  const action = ACTIONS[opts.action];
  await withSpinner(
    action.progress(name),
    () => action.run(opts.ideId, opts.projectDir, opts.scope),
    {
      succeed: action.done(name),
    },
  );
}
