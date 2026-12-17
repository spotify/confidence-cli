import { existsSync, realpathSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { CONFIG_DIR_ENV, ENV_VARS, isWindows } from '@spotify-confidence/shared-kernel';
import { TEST_REFRESH_TOKEN, writeConfig, writeCredentials } from '../internal/config-files.js';
import { TerminalSession } from './terminal/index.js';
import { createProjectDir, type ProjectType } from '../scaffold/index.js';
import { createMockBinDir, type MockIdeCommand } from './mocks/binaries/index.js';

/**
 * Creates an isolated {@link TerminalSession} pre-configured for e2e testing.
 *
 * Each call sets up a fresh temporary project directory with mock IDE
 * binaries on `PATH`, optional pre-seeded auth tokens, and the standard
 * e2e environment. The temp directory is registered for automatic cleanup
 * when the session is disposed (via `using`).
 *
 * @param options - Session configuration.
 * @param options.project - Project scaffold type. `'react'` writes a
 *   `package.json` with a React dependency so the wizard can auto-detect
 *   the framework. `'empty'` creates a bare directory. @defaultValue `'react'`
 * @param options.extraArgs - Additional CLI arguments.
 * @param options.env - Extra environment variables.
 * @param options.token - Pre-seed a Confidence auth token (JWT string).
 *   When set, the session writes the token to the temp directory so the
 *   wizard finds it on startup.
 * @param options.refreshToken - Refresh token written alongside the auth
 *   token. Pass `null` to simulate a missing refresh token.
 *   @defaultValue `'test-refresh-token'`
 * @param options.config - Pre-seed Confidence config values (e.g. `{ ide: 'cursor' }`).
 *   Written to `config.json` in the session's config directory.
 * @param options.systemPath - Override `PATH` to control which system
 *   binaries the wizard's system check can find.
 *   @defaultValue the directories of `node` and `git`, plus `/usr/bin` and `/bin`
 * @param options.ideCommands - Which mock IDE commands are on `PATH`. The IDE
 *   picker depends on them. @defaultValue all of them
 * @returns A disposable {@link TerminalSession} ready for interaction.
 *
 * @example
 * ```ts
 * using session = createSession();
 * await session.waitForText('Welcome');
 *
 * // With a pre-seeded expired token
 * using session = createSession({ token: buildTestJwt({ exp: 0 }) });
 * ```
 */
export function createSession({
  project = 'react',
  extraArgs = [],
  env = {},
  token,
  refreshToken = TEST_REFRESH_TOKEN,
  config,
  systemPath = defaultSystemPath(),
  ideCommands,
}: {
  project?: ProjectType;
  extraArgs?: string[];
  env?: Record<string, string>;
  token?: string;
  refreshToken?: string | null;
  config?: Record<string, string>;
  systemPath?: string;
  ideCommands?: readonly MockIdeCommand[];
} = {}): TerminalSession {
  const { path: projectDir } = createProjectDir(project);
  const ownBinDir = ideCommands && mkdtempSync(join(tmpdir(), 'e2e-bin-'));
  const mockBinDir = ownBinDir
    ? createMockBinDir(ownBinDir, ideCommands)
    : process.env.E2E_MOCK_BIN_DIR!;

  // Always isolated: a device sign-in in the session saves credentials here, never in ~/.config.
  const configDir = mkdtempSync(join(tmpdir(), 'e2e-config-'));
  seedConfigDir(configDir, { token, refreshToken, config });
  const sessionEnv: Record<string, string> = {
    PATH: `${mockBinDir}${delimiter}${systemPath}`,
    [CONFIG_DIR_ENV]: configDir,
    // An inherited token would override the credentials under test.
    [ENV_VARS.token]: '',
    ...env,
  };

  const session = new TerminalSession({
    cliPath: process.env.E2E_CLI_PATH!,
    // The wizard as people reach it: `confidence quickstart`, in the compiled binary.
    args: ['quickstart', '--debug', '--dir', projectDir, ...extraArgs],
    env: sessionEnv,
    cwd: projectDir,
  });

  session.addTempDir(projectDir);
  session.addTempDir(configDir);
  if (ownBinDir) session.addTempDir(ownBinDir);
  return session;
}

function seedConfigDir(
  dir: string,
  opts: {
    token?: string;
    refreshToken?: string | null;
    config?: Record<string, string>;
  },
): void {
  if (opts.token) {
    writeCredentials(dir, {
      accessToken: opts.token,
      ...(opts.refreshToken ? { refreshToken: opts.refreshToken } : {}),
    });
  }

  if (opts.config) writeConfig(dir, opts.config);
}

/**
 * Only what the wizard's system check needs, so real IDE CLIs on the machine running the
 * tests never change what the wizard offers. Windows keeps the full `PATH`.
 */
/**
 * The real directory of the `node` on PATH, which the wizard's system check looks for.
 * Not `process.execPath`: tests run on Bun, whose directory may hold other tools (e.g. git).
 */
export function nodeDir(): string {
  const node = Bun.which('node');
  if (!node) throw new Error('e2e tests need Node.js on PATH: the wizard checks for it.');
  return dirname(realpathSync(node));
}

function defaultSystemPath(): string {
  const path = process.env.PATH ?? '';
  if (isWindows) return path;

  const gitDir = path.split(delimiter).find((dir) => dir && existsSync(join(dir, 'git')));
  const dirs = [nodeDir(), gitDir, '/usr/bin', '/bin'];
  return [...new Set(dirs.filter(Boolean))].join(delimiter);
}
