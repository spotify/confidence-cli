import type { JsonObject } from '@spotify-confidence/shared-kernel';
import { isRecord, requireRecord, requireString } from '@spotify-confidence/core';
import { checkResourceName, qualify } from '@network/rest/index.js';
import { FLAGS } from './api.js';

/** The flag's resource name (`flags/<key>`) from the `flag-key` argument. */
export function flagName(argv: Record<string, unknown>): string {
  const name = qualify(FLAGS, requireString(argv['flag-key'], 'Flag key'));
  checkResourceName(name, FLAGS);
  return name;
}

export type VariantInput = { key: string; value: JsonObject };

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

function variantKey(flagKey: string, name: string): string {
  const prefix = `flags/${flagKey}/variants/`;
  if (name.startsWith('flags/') && !name.startsWith(prefix)) {
    throw new Error(`Variant ${name} does not belong to flag ${flagKey}.`);
  }
  return name.startsWith(prefix) ? name.slice(prefix.length) : name;
}

function parseVariant(flagKey: string, entry: unknown): VariantInput {
  if (isRecord(entry)) {
    const key = variantKey(flagKey, requireString(entry.name, 'Variant name'));
    if (entry.value === undefined) {
      throw new Error(`Variant "${key}" has no value. Give it a "value" object.`);
    }
    return { key, value: requireRecord(entry.value, `Value of variant "${key}"`) as JsonObject };
  }
  const text = requireString(entry, 'Variant');
  const split = text.indexOf('=');
  if (split <= 0) {
    throw new Error(
      `Variant "${text}" has no value. Pass a JSON value matching the schema, e.g. ${VARIANT_EXAMPLE}.`,
    );
  }
  const key = variantKey(flagKey, text.slice(0, split));
  return { key, value: parseJsonObject(text.slice(split + 1), `Value of variant "${key}"`) };
}

/**
 * Variants from `--variant key=<json>` strings or `{ name, value }` objects (from `--from-file`).
 * Every variant needs a value: one without would resolve to the flag's default.
 */
export function parseVariants(flagKey: string, raw: unknown): VariantInput[] {
  if (raw === undefined) return [];
  const entries = Array.isArray(raw) ? raw : [raw];
  return entries.map((entry) => parseVariant(flagKey, entry));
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
