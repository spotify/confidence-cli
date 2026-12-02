import type { Argv } from 'yargs';
import { noop } from '@spotify-confidence/shared-kernel';
import { resolveIde } from '@features/ide/index.js';
import {
  runPluginAction,
  resolveScope,
  type PluginAction,
  requireClaudeForScope,
  scopeDescription,
} from '@features/plugin/index.js';
import { safely, dryRunGuard, resolveProjectDir } from '@utils/index.js';
import { dirOption, ideOption } from './options.js';

export const pluginCommand = {
  command: 'plugin <action>',
  describe: 'Manage the Confidence AI plugin for your IDE',
  builder(yargs: Argv) {
    return yargs
      .option('dir', dirOption())
      .option('ide', ideOption('AI coding agent to configure'))
      .option('scope', {
        type: 'string',
        choices: ['project', 'local', 'global'] as const,
        describe: scopeDescription(),
      })
      .command(
        'install',
        'Install the Confidence AI plugin for your AI coding agent',
        noop,
        safely(pluginAction('install')),
      )
      .command(
        'update',
        'Update the Confidence AI plugin to the latest version',
        noop,
        safely(pluginAction('update')),
      )
      .command(
        'uninstall',
        'Remove the Confidence AI plugin from your AI coding agent',
        noop,
        safely(pluginAction('uninstall')),
      )
      .demandCommand(1, 'Run "confidence plugin --help" to see available actions.')
      .strict();
  },
  handler: noop,
};

function pluginAction(action: PluginAction) {
  return async (argv: Record<string, unknown>): Promise<void> => {
    const ide = await resolveIde(argv.ide as string | undefined);
    const scope = resolveScope(argv);
    requireClaudeForScope(ide, scope);
    if (dryRunGuard(argv, { action, ide, scope })) return;
    await runPluginAction({ action, ideId: ide, projectDir: resolveProjectDir(argv), scope });
  };
}
