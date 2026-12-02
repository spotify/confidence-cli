import { apiFailure } from '@spotify-confidence/core';
import {
  checkHint,
  getOperation,
  getResource,
  readResource,
  runRestOperation,
  sendOnce,
  type RestCall,
  type RestOperation,
} from '@network/rest/index.js';
import { validateAllocations } from '@utils/index.js';
import { resolveInput } from '@input/index.js';
import type { FlagRule } from './api.js';
import { printRules, shortName, variantResourceName } from './format.js';
import { FLAGS, flagName, SEGMENTS } from './rest.js';

const BUCKET_COUNT = 10_000;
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

function assignmentSpec(variants: string[], allocations: Record<string, number>) {
  let lower = 0;
  const assignments: Record<string, unknown>[] = variants.map((variant, index) => {
    const upper = lower + Math.round((Object.values(allocations)[index] * BUCKET_COUNT) / 100);
    const assignment = {
      assignmentId: variant,
      variant: { variant },
      bucketRanges: [{ lower, upper }],
    };
    lower = upper;
    return assignment;
  });
  if (lower < BUCKET_COUNT) {
    assignments.push({
      assignmentId: 'fallthrough',
      fallthrough: {},
      bucketRanges: [{ lower, upper: BUCKET_COUNT }],
    });
  }
  return { bucketCount: BUCKET_COUNT, assignments };
}

function addRuleOperation(argv: Record<string, unknown>): RestOperation {
  const name = flagName(argv);
  const key = shortName(name);
  const { allocations, targetingKey = DEFAULT_TARGETING_KEY } = ruleInput(argv);
  validateAllocations(allocations);
  const variants = Object.keys(allocations).map((variant) => variantResourceName(key, variant));

  const segmentRequest: RestCall = {
    method: 'POST',
    path: `/v1/${SEGMENTS.collection}`,
    body: { flag: name, allocation: { proportion: { value: '1.0' } }, targeting: {} },
  };
  const rule = {
    enabled: true,
    assignmentSpec: assignmentSpec(variants, allocations),
    targetingKeySelector: targetingKey,
    labels: { cliCreated: 'true', ruleType: 'conditional_targeting' },
  };
  const ruleRequest: RestCall = { method: 'POST', path: `/v1/${name}/rules`, body: rule };
  const check = checkHint(FLAGS, name);

  return {
    request: segmentRequest,
    local: { then: ruleRequest },
    run: async (token) => {
      const flag = await getResource(token, FLAGS, name);
      if (!flag.ok) return flag;
      const known = ((flag.data.variants as { name: string }[] | undefined) ?? []).map(
        (variant) => variant.name,
      );
      const missing = variants.filter((variant) => !known.includes(variant));
      if (missing.length > 0) {
        return apiFailure(
          `Variant ${missing.map(shortName).join(', ')} does not exist on flag ${key}. Available variants: ${known.map(shortName).join(', ')}.`,
        );
      }

      const segment = await sendOnce(token, FLAGS.service, segmentRequest, {
        read: (data) => readResource(SEGMENTS, data),
        check,
      });
      if (!segment.ok) return segment;

      const created = await sendOnce(
        token,
        FLAGS.service,
        { ...ruleRequest, body: { ...rule, segment: segment.data.name } },
        { read: (data) => readResource(FLAGS, data), check },
      );
      if (created.ok) return created;
      return apiFailure(
        `${created.error.message} Segment ${segment.data.name} was created but no rule uses it.`,
      );
    },
  };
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
  await runRestOperation(argv, () => (showing ? showRulesOperation(argv) : addRuleOperation(argv)));
}
