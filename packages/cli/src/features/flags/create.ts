import { createOperation, runRestOperation } from '@network/rest/index.js';
import { resolveClient } from '@features/iam/index.js';
import { resolveInput } from '@input/index.js';
import { shortName, variantResourceName } from './format.js';
import { FLAGS, flagName } from './rest.js';

export async function createFlagCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const name = flagName(argv);
    const key = shortName(name);
    const opts = resolveInput(argv, ['description', 'variant', 'client']);
    const description = opts.description as string | undefined;
    const variants = (opts.variant as string[] | undefined) ?? [];
    const client = opts.client as string | undefined;

    const body = {
      schema: { schema: { enabled: { boolSchema: {} } } },
      variants:
        variants.length > 0
          ? variants.map((variant) => ({ name: variantResourceName(key, variant), value: {} }))
          : [
              { name: variantResourceName(key, 'disabled'), value: { enabled: false } },
              { name: variantResourceName(key, 'enabled'), value: { enabled: true } },
            ],
      ...(description ? { description } : {}),
    };
    const create = createOperation(FLAGS, body, { id: key });
    if (client === undefined) return create;

    return {
      ...create,
      local: { client },
      run: async (token) => {
        const resolved = await resolveClient(token, client);
        if (!resolved.ok) return resolved;
        return createOperation(FLAGS, { ...body, clients: [resolved.data] }, { id: key }).run(
          token,
        );
      },
    };
  });
}
