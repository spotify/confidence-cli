import type { Argv } from 'yargs';
import type { JsonObject } from '@spotify-confidence/shared-kernel';
import { warn } from '@output/index.js';
import { readFileData } from './read-file.js';
import { applyAliases } from './aliases.js';

const DEFAULTED_KEYS = Symbol('defaultedKeys');

type TaggedArgv = JsonObject & { [DEFAULTED_KEYS]?: ReadonlySet<string> };

type ParsedWithDefaults = { defaulted?: Record<string, boolean> };

/**
 * Records which argv keys were filled in by yargs defaults, so `resolveInput`
 * can let `--from-file` values override defaults but not flags the user typed.
 */
export function explicitFlagsMiddleware(cli: Argv) {
  return function tagDefaultedKeys(argv: Record<string, unknown>): void {
    const parsed = cli.parsed as ParsedWithDefaults | false;
    const defaulted = Object.keys((parsed && parsed.defaulted) || {});
    Object.defineProperty(argv, DEFAULTED_KEYS, { value: new Set(defaulted), enumerable: false });
  };
}

function pickDefined(source: JsonObject, keys: string[]): JsonObject {
  const out: JsonObject = {};

  for (const key of keys) {
    if (source[key] != null) {
      out[key] = source[key];
    }
  }

  return out;
}

function splitByOrigin(argv: TaggedArgv, keys: string[]) {
  const defaulted = argv[DEFAULTED_KEYS] ?? new Set<string>();
  const values = pickDefined(argv, keys);
  const defaults: JsonObject = {};
  const explicit: JsonObject = {};

  for (const [key, value] of Object.entries(values)) {
    if (defaulted.has(key)) defaults[key] = value;
    else explicit[key] = value;
  }

  return { defaults, explicit };
}

/** Precedence: yargs defaults < `--from-file` values < flags passed on the command line. */
export function resolveInput<T extends JsonObject>(argv: JsonObject, keys: string[]): T;
export function resolveInput<T extends JsonObject>(argv: JsonObject, fromFlags: () => T): T;
export function resolveInput<T extends JsonObject>(
  argv: JsonObject,
  keysOrFromFlags: string[] | (() => T),
): T {
  const fileData = applyAliases(readFileData(argv));

  if (typeof keysOrFromFlags === 'function') {
    return { ...fileData, ...keysOrFromFlags() } as T;
  }

  const keys = keysOrFromFlags;
  const unknown = Object.keys(fileData).filter((k) => !keys.includes(k));
  if (unknown.length > 0) {
    warn(`unknown keys in file ignored: ${unknown.join(', ')}`);
  }

  const { defaults, explicit } = splitByOrigin(argv, keys);
  return { ...defaults, ...pickDefined(fileData, keys), ...explicit } as T;
}
