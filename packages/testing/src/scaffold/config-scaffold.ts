import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CONFIG_DIR_ENV, CONFIG_FILE } from '@spotify-confidence/shared-kernel';
import { writeConfig } from '../internal/config-files.js';

type ConfigValues = Record<string, string>;

/**
 * Creates an isolated config directory and sets `CONFIDENCE_CONFIG_DIR`
 * to point to it. Optionally seeds `config.json` with initial values.
 * Supports `Symbol.dispose` for automatic cleanup.
 *
 * @example
 * ```ts
 * using config = createConfigDir();
 * using config = createConfigDir({ ide: 'cursor' });
 * ```
 */
export function createConfigDir(initial?: ConfigValues) {
  const dir = mkdtempSync(join(tmpdir(), 'confidence-config-test-'));
  const prev = process.env[CONFIG_DIR_ENV];
  process.env[CONFIG_DIR_ENV] = dir;

  if (initial) writeConfig(dir, initial);

  return {
    path: dir,
    readConfig(): ConfigValues {
      try {
        return JSON.parse(readFileSync(join(dir, CONFIG_FILE), 'utf-8'));
      } catch {
        return {};
      }
    },
    [Symbol.dispose]() {
      if (prev === undefined) delete process.env[CONFIG_DIR_ENV];
      else process.env[CONFIG_DIR_ENV] = prev;
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        // best-effort cleanup
      }
    },
  };
}
