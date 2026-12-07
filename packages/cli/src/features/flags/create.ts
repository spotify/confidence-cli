import { runRestOperation } from '@network/rest/index.js';
import { resolveInput } from '@input/index.js';
import { createFlagOperation } from './api.js';
import { shortName } from './format.js';
import { flagName, parseSchema, parseVariants } from './input.js';

export async function createFlagCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const opts = resolveInput(argv, ['description', 'variant', 'schema', 'client']);
    const name = flagName(argv);
    return createFlagOperation({
      name,
      variants: parseVariants(shortName(name), opts.variant),
      schema: parseSchema(opts.schema),
      description: opts.description as string | undefined,
      client: opts.client as string | undefined,
    });
  });
}
