import type { ResourceType } from '@network/rest/index.js';

/** EvaluationContextSchemaField.Kind (confidence.flags.admin.v1), by the type name the CLI shows. */
const KINDS = {
  string: 'STRING_KIND',
  number: 'NUMBER_KIND',
  boolean: 'BOOL_KIND',
  null: 'NULL_KIND',
} as const;

const ALIASES: Record<string, keyof typeof KINDS> = {
  double: 'number',
  integer: 'number',
  int: 'number',
  bool: 'boolean',
};

export const FIELD_OVERRIDES: ResourceType = {
  service: 'flags',
  collection: 'evaluationContextFieldOverrides',
  listCommand: 'recordings targeting-key show <client>',
};

/** The proto kind for a `--field-type` such as `string`, `int` or `bool`. */
export function kindOf(type: string): string {
  const name = type.toLowerCase();
  const kind = KINDS[(ALIASES[name] ?? name) as keyof typeof KINDS];
  if (kind === undefined || kind === KINDS.null) {
    throw new Error(`Unsupported field type "${type}". Use string, number or boolean.`);
  }
  return kind;
}

/** The type name for a proto kind, or `unknown`. */
export function typeOf(kind: unknown): string {
  return Object.entries(KINDS).find(([, value]) => value === kind)?.[0] ?? 'unknown';
}
