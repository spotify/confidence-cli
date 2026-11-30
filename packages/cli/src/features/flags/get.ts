import { getFlag } from '@network/index.js';
import { extractFlags, fail, isJsonOutput, message, print } from '@output/index.js';
import { withCrossCutting } from '@composition';
import { flagKey, flagStatus, printRules, shortName } from './format.js';

export const getFlagCmd = withCrossCutting(async function getFlagCmd(argv, token) {
  const result = await getFlag(token, argv['flag-key'] as string);

  if (!result.ok) {
    fail(result.error.message);
    return;
  }

  const flag = result.data;
  const flags = extractFlags(argv);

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
});
