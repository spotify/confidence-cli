import { runRestOperation } from '@network/rest/index.js';
import { resolveInput } from '@input/index.js';
import { createFlagOperation } from './api.js';
import { flagName } from './input.js';

export async function createFlagCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const opts = resolveInput(argv, ['description', 'variant', 'client']);
    return createFlagOperation({
      name: flagName(argv),
      variants: (opts.variant as string[] | undefined) ?? [],
      description: opts.description as string | undefined,
      client: opts.client as string | undefined,
    });
  });
}
