import { isJsonOutput, message, print, type FormatFlags } from '@output/index.js';
import { getOperation, runRestOperation } from '@network/rest/index.js';
import { FLAGS, type FlagResource } from './api.js';
import { flagKey, flagStatus, printRules, shortName } from './format.js';
import { flagName } from './input.js';

function render(data: unknown, flags: FormatFlags): void {
  const flag = data as FlagResource;
  print({
    data: {
      'Flag Key': flagKey(flag),
      Description: flag.description ?? '',
      Status: flagStatus(flag),
      Created: flag.createTime ?? '',
      Updated: flag.updateTime ?? '',
    },
    json: flag,
    flags,
  });

  if (isJsonOutput(flags)) return;

  if (flag.variants && flag.variants.length > 0) {
    message('');
    message('Variants:');
    print({
      data: flag.variants.map((v) => ({
        name: shortName(v.name),
        description: v.description ?? '',
      })),
      columns: [
        { key: 'name', header: 'Name' },
        { key: 'description', header: 'Description' },
      ],
      flags,
    });
  }

  if (flag.rules && flag.rules.length > 0) {
    message('');
    message('Targeting Rules:');
    printRules(flag.rules, flags);
  }
}

export async function getFlagCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => ({ ...getOperation(FLAGS, flagName(argv)), render }));
}
