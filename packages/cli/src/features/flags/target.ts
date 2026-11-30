import { getFlag, addTargetingRule } from './api.js';
import { extractFlags, markFailed, printMcpResult } from '@output/index.js';
import { withCrossCutting } from '@composition';
import { unwrapApiResult } from '@network/index.js';
import { dryRunGuard, validateAllocations } from '@utils/index.js';
import { resolveInput } from '@input/index.js';
import { printRules } from './format.js';

function parseAllocations(spec: string): Record<string, number> {
  const allocations: Record<string, number> = {};
  for (const pair of spec.split(',')) {
    const colonIdx = pair.indexOf(':');
    if (colonIdx === -1) {
      throw new Error(`Invalid allocation format "${pair}". Expected "variant:percentage".`);
    }
    const variant = pair.slice(0, colonIdx).trim();
    const pct = Number(pair.slice(colonIdx + 1).trim());
    if (!variant || Number.isNaN(pct)) {
      throw new Error(`Invalid allocation format "${pair}". Expected "variant:percentage".`);
    }
    allocations[variant] = pct;
  }
  return allocations;
}

export const targetFlagCmd = withCrossCutting(async function targetFlagCmd(argv, token) {
  const flagKey = argv['flag-key'] as string;

  let allocations: Record<string, number> | undefined;
  let targetingKey = argv['targeting-key'] as string | undefined;

  if (argv['from-file']) {
    const opts = resolveInput(argv, ['targeting-key', 'variant-allocations']);
    allocations = (opts['variant-allocations'] as Record<string, number>) ?? {};
    targetingKey = opts['targeting-key'] as string | undefined;

    if (Object.keys(allocations).length === 0) {
      markFailed(
        'File must contain "variantAllocations" (e.g. {"variantAllocations": {"on": 80}}).',
      );
      return;
    }
  } else if (argv.add) {
    allocations = parseAllocations(argv.add as string);
  }

  if (allocations) {
    validateAllocations(allocations);

    if (dryRunGuard(argv, { flagKey, variantAllocations: allocations, targetingKey })) return;

    const result = await addTargetingRule(token, flagKey, {
      variantAllocations: allocations,
      targetingKey,
    });
    printMcpResult(result, argv);
    return;
  }

  const rules = unwrapApiResult(await getFlag(token, flagKey)).rules ?? [];
  printRules(rules, extractFlags(argv), { json: rules, empty: 'No targeting rules configured.' });
});
