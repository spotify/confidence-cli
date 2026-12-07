import { getOperation, runRestOperation, type RestOperation } from '@network/rest/index.js';
import { validateAllocations } from '@utils/index.js';
import { resolveInput } from '@input/index.js';
import { addRuleOperation, FLAGS, type FlagRule } from './api.js';
import { printRules } from './format.js';
import { flagName } from './input.js';

const DEFAULT_TARGETING_KEY = 'user_id';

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

function ruleInput(argv: Record<string, unknown>) {
  if (argv['from-file'] === undefined) {
    return {
      allocations: parseAllocations(argv.add as string),
      targetingKey: argv['targeting-key'] as string | undefined,
    };
  }
  const opts = resolveInput(argv, ['targeting-key', 'variant-allocations']);
  const allocations = (opts['variant-allocations'] as Record<string, number> | undefined) ?? {};
  if (Object.keys(allocations).length === 0) {
    throw new Error(
      'File must contain "variantAllocations" (e.g. {"variantAllocations": {"on": 80}}).',
    );
  }
  return { allocations, targetingKey: opts['targeting-key'] as string | undefined };
}

function addRule(argv: Record<string, unknown>): RestOperation {
  const { allocations, targetingKey = DEFAULT_TARGETING_KEY } = ruleInput(argv);
  validateAllocations(allocations);
  return addRuleOperation({ name: flagName(argv), allocations, targetingKey });
}

function showRulesOperation(argv: Record<string, unknown>): RestOperation {
  return {
    ...getOperation(FLAGS, flagName(argv)),
    render: (flag, flags) => {
      const rules = (flag as { rules?: FlagRule[] }).rules ?? [];
      printRules(rules, flags, { json: rules, empty: 'No targeting rules configured.' });
    },
  };
}

export async function targetFlagCmd(argv: Record<string, unknown>): Promise<void> {
  const showing = argv.add === undefined && argv['from-file'] === undefined;
  await runRestOperation(argv, () => (showing ? showRulesOperation(argv) : addRule(argv)));
}
