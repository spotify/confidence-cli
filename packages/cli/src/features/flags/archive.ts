import { isJsonOutput, message, print } from '@output/index.js';
import { runRestOperation } from '@network/rest/index.js';
import { archiveFlagOperation } from './api.js';
import { shortName } from './format.js';
import { flagName } from './input.js';

export async function archiveFlagCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const name = flagName(argv);
    return {
      ...archiveFlagOperation(name),
      render: (data, flags) => {
        if (isJsonOutput(flags)) print({ data: {}, json: data, flags });
        else message(`Flag "${shortName(name)}" archived.`);
      },
    };
  });
}
