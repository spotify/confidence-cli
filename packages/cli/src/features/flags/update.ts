import type { JsonObject } from '@spotify-confidence/shared-kernel';
import { getFlag, updateFlag } from './api.js';
import { extractFlags, markFailed, print } from '@output/index.js';
import { withCrossCutting } from '@composition';
import { unwrapApiResult } from '@network/index.js';
import { dryRunGuard } from '@utils/index.js';
import { resolveInput } from '@input/index.js';
import { flagKey, flagStatus, shortName, variantResourceName } from './format.js';

export const updateFlagCmd = withCrossCutting(async function updateFlagCmd(argv, token) {
  const key = argv['flag-key'] as string;

  const opts = resolveInput(argv, ['description', 'add-variant']);
  const description = opts.description as string | undefined;
  const addVariants = opts['add-variant'] as string[] | undefined;

  const body: JsonObject = {};
  if (description !== undefined) body.description = description;
  if (addVariants && addVariants.length > 0) {
    const existing = unwrapApiResult(await getFlag(token, key));
    const existingVariants = existing.variants ?? [];
    const existingNames = new Set(existingVariants.map((v) => shortName(v.name)));
    const newVariants = addVariants
      .filter((v) => !existingNames.has(v))
      .map((v) => ({ name: variantResourceName(key, v) }));
    body.variants = [...existingVariants, ...newVariants];
  }

  if (Object.keys(body).length === 0) {
    markFailed('Provide at least one of --description, --add-variant, or --from-file.');
    return;
  }

  if (dryRunGuard(argv, { flagKey: key, ...body })) return;

  const flag = unwrapApiResult(await updateFlag(token, key, body));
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
});
