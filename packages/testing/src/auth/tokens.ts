import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CONFIG_DIR_ENV, noop } from '@spotify-confidence/shared-kernel';
import { TEST_REFRESH_TOKEN, writeCredentials } from '../internal/config-files.js';
import { buildExpiredJwt, buildTestJwt } from './jwt.js';
import type { TokenType } from './types.js';

const DEFAULT_EMAIL = 'existing@example.com';

type Claims = Record<string, unknown>;

const SCAFFOLDS: Record<TokenType, (dir: string, claims: Claims) => void> = {
  none: noop,
  valid: (dir, claims) =>
    writeCredentials(dir, { accessToken: buildTestJwt({ email: DEFAULT_EMAIL, ...claims }) }),
  'with-refresh': (dir, claims) =>
    writeCredentials(dir, {
      accessToken: buildTestJwt({ email: DEFAULT_EMAIL, ...claims }),
      refreshToken: TEST_REFRESH_TOKEN,
    }),
  expired: (dir) => writeCredentials(dir, { accessToken: buildExpiredJwt() }),
  stale: (dir) =>
    writeCredentials(dir, { accessToken: buildExpiredJwt(), refreshToken: TEST_REFRESH_TOKEN }),
};

/**
 * Creates an isolated config directory with the requested credential
 * scaffold and sets `CONFIDENCE_CONFIG_DIR` to point to it. Supports
 * `Symbol.dispose` for automatic cleanup.
 *
 * @param type - A named scaffold.
 *   @defaultValue `'valid'`
 * @param claims - Extra JWT claims for the `valid` and `with-refresh` tokens.
 * @returns An object with a disposer that removes the config directory.
 *
 * @example
 * ```ts
 * using _auth = prepareAuthTokens('none');
 * using _auth = prepareAuthTokens('valid');
 * using _auth = prepareAuthTokens('with-refresh');
 * ```
 */
export function prepareAuthTokens(type: TokenType = 'valid', claims: Claims = {}) {
  const configDir = mkdtempSync(join(tmpdir(), 'confidence-auth-test-'));
  const previous = process.env[CONFIG_DIR_ENV];
  process.env[CONFIG_DIR_ENV] = configDir;

  SCAFFOLDS[type](configDir, claims);

  return {
    [Symbol.dispose]() {
      if (previous === undefined) delete process.env[CONFIG_DIR_ENV];
      else process.env[CONFIG_DIR_ENV] = previous;
      try {
        rmSync(configDir, { recursive: true, force: true });
      } catch {
        // best-effort cleanup
      }
    },
  };
}
