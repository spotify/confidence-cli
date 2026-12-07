import { print, type Column, type FormatFlags } from '@output/index.js';
import type { FlagResource, FlagRule } from './api.js';

export function flagStatus(flag: { archived?: boolean; enabled?: boolean }): string {
  if (flag.archived) return 'archived';
  return flag.enabled ? 'enabled' : 'disabled';
}

/** Every variant name of the flag `flags/<key>` starts with this. */
export function variantPrefix(flagName: string): string {
  return `${flagName}/variants/`;
}

export function variantResourceName(flagKey: string, variant: string): string {
  return `${variantPrefix(`flags/${flagKey}`)}${variant}`;
}

/** Last segment of a resource name, e.g. `flags/x/variants/on` → `on`. */
export function shortName(resourceName: string): string {
  return resourceName.split('/').pop() ?? resourceName;
}

export function flagKey(flag: FlagResource): string {
  return flag.flagId ?? flag.name.replace(/^flags\//, '');
}

type RuleRow = { name: string; enabled: string; targetingKey: string };

const RULE_COLUMNS: Column<RuleRow>[] = [
  { key: 'name', header: 'Rule' },
  { key: 'enabled', header: 'Enabled' },
  { key: 'targetingKey', header: 'Targeting Key' },
];

export function printRules(
  rules: FlagRule[],
  flags: FormatFlags,
  opts?: { empty?: string; json?: unknown },
): void {
  print<RuleRow>({
    data: rules.map((r) => ({
      name: shortName(r.name),
      enabled: String(r.enabled ?? false),
      targetingKey: r.targetingKeySelector ?? '',
    })),
    columns: RULE_COLUMNS,
    flags,
    ...opts,
  });
}
