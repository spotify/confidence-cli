import { extractFlags, print } from '@output/index.js';
import { runRestOperation } from '@network/rest/index.js';
import { resolveInput } from '@input/index.js';
import { updateFlagOperation, type FlagResource } from './api.js';
import { flagKey, flagStatus, shortName } from './format.js';
import { flagName, parseVariants } from './input.js';

export async function updateFlagCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const opts = resolveInput(argv, ['description', 'add-variant']);
    const description = opts.description as string | undefined;
    const name = flagName(argv);
    const addVariants = parseVariants(shortName(name), opts['add-variant']);
    if (description === undefined && addVariants.length === 0) {
      throw new Error('Provide at least one of --description, --add-variant, or --from-file.');
    }
    return {
      ...updateFlagOperation({ name, description, addVariants }),
      render: (data) => {
        const flag = data as FlagResource;
        print({
          data: {
            'Flag Key': flagKey(flag),
            Description: flag.description ?? '',
            Status: flagStatus(flag),
            Updated: flag.updateTime ?? '',
          },
          json: flag,
          flags: extractFlags(argv),
        });
      },
    };
  });
}
