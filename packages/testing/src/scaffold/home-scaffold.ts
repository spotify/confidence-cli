import { stubEnv } from '../mocks/index.js';

/**
 * Stubs `HOME` and `USERPROFILE` environment variables to `dir`, isolating the test
 * from real user config files (`~/.cursor/`, `~/.claude.json`, etc.) across platforms.
 * Supports `Symbol.dispose` for automatic cleanup (restores only `HOME` and `USERPROFILE`).
 *
 * @example
 * ```ts
 * using project = createProjectDir();
 * using _home = isolateHome(project.path);
 * ```
 */
export function isolateHome(dir: string) {
  const home = stubEnv('HOME', dir);
  const userProfile = stubEnv('USERPROFILE', dir);

  return {
    [Symbol.dispose]() {
      userProfile[Symbol.dispose]();
      home[Symbol.dispose]();
    },
  };
}
