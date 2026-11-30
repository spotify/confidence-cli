import type { Argv } from 'yargs';
import { noop } from '@spotify-confidence/shared-kernel';
import { resolveIde } from '@features/ide/index.js';
import {
  installPluginForIde,
  uninstallPluginForIde,
  updatePluginForIde,
  resolveScope,
  requireClaudeForScope,
} from '@features/plugin/index.js';
import { safely, dryRunGuard, resolveProjectDir, stringArg } from '@utils/index.js';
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
        describe: 'Installation scope (only supported for Claude Code)',
      })
      .command(
        'install',
        'Install the Confidence AI plugin for your AI coding agent',
        noop,
        safely(pluginAction('install', installPluginForIde)),
      )
      .command(
        'update',
        'Update the Confidence AI plugin to the latest version',
        noop,
        safely(pluginAction('update', updatePluginForIde)),
      )
      .command(
        'uninstall',
        'Remove the Confidence AI plugin from your AI coding agent',
        noop,
        safely(pluginAction('uninstall', uninstallPluginForIde)),
      )
      .demandCommand(1, 'Run "confidence plugin --help" to see available actions.')
      .strict();
  },
  handler() {},
};

function pluginAction(action: string, run: typeof installPluginForIde) {
  return async (argv: Record<string, unknown>): Promise<void> => {
    const ide = await resolveIde(stringArg(argv, 'ide'));
    const scope = resolveScope(argv);
    requireClaudeForScope(ide, scope);
    if (dryRunGuard(argv, { action, ide, scope })) return;
    await run(ide, resolveProjectDir(argv), scope);
  };
}
