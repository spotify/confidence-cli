import type { JsonObject } from '@spotify-confidence/shared-kernel';
import { isRecord, requireRecord, requireString } from '@spotify-confidence/core';
import { checkResourceName, qualify } from '@network/rest/index.js';
import { FLAGS, type NewVariant } from './api.js';
import { shortName, variantPrefix } from './format.js';

export function flagName(argv: Record<string, unknown>): string {
  const name = qualify(FLAGS, requireString(argv['flag-key'], 'Flag key'));
  checkResourceName(name, FLAGS);
  return name;
}

const VARIANT_EXAMPLE = `--variant on='{"enabled":true}'`;

function parseJsonObject(text: string, label: string): JsonObject {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`${label} is not valid JSON: ${text}`);
  }
  return requireRecord(parsed, label) as JsonObject;
}

/** A variant's full resource name from its key or full name, which must belong to the flag. */
function variantName(flag: string, given: string): string {
  const prefix = variantPrefix(flag);
  const name = given.startsWith('flags/') ? given : `${prefix}${given}`;
  if (!name.startsWith(prefix)) {
    throw new Error(`Variant ${given} does not belong to ${flag}.`);
  }
  return name;
}

function parseVariant(flag: string, entry: unknown): NewVariant {
  if (isRecord(entry)) {
    const name = variantName(flag, requireString(entry.name, 'Variant name'));
    if (entry.value === undefined) {
      throw new Error(`Variant "${shortName(name)}" has no value. Give it a "value" object.`);
    }
    const value = requireRecord(entry.value, `Value of variant "${shortName(name)}"`);
    return { name, value: value as JsonObject };
  }
  const text = requireString(entry, 'Variant');
  const split = text.indexOf('=');
  if (split <= 0) {
    throw new Error(
      `Variant "${text}" has no value. Pass a JSON value matching the schema, e.g. ${VARIANT_EXAMPLE}.`,
    );
  }
  const name = variantName(flag, text.slice(0, split));
  return {
    name,
    value: parseJsonObject(text.slice(split + 1), `Value of variant "${shortName(name)}"`),
  };
}

/**
 * Variants of `flag` from `--variant key=<json>` strings or `{ name, value }` objects (from
 * `--from-file`). Every variant needs a value: one without would resolve to the flag's default.
 */
export function parseVariants(flag: string, raw: unknown): NewVariant[] {
  if (raw === undefined) return [];
  const entries = Array.isArray(raw) ? raw : [raw];
  return entries.map((entry) => parseVariant(flag, entry));
}

/**
 * The flag schema in the API's `StructFlagSchema` shape, `{ "schema": { <field>: <FlagSchema> } }`,
 * as a JSON string (`--schema`) or an object (`--from-file`).
 */
export function parseSchema(raw: unknown): JsonObject | undefined {
  if (raw === undefined) return undefined;
  const value =
    typeof raw === 'string' ? parseJsonObject(raw, 'Schema') : requireRecord(raw, 'Schema');
  const keys = Object.keys(value);
  if (keys.length !== 1 || keys[0] !== 'schema' || !isRecord(value.schema)) {
    throw new Error(
      `Schema must look like {"schema":{"enabled":{"boolSchema":{}}}}: an object with only a "schema" map of field names to field schemas.`,
    );
  }
  return value as JsonObject;
}
