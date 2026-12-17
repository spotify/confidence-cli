import { existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { isStandaloneBinary } from '../system/runtime.js';

type ResolveBinOptions = {
  /** Override `process.platform` (tests). @defaultValue `process.platform` */
  platform?: NodeJS.Platform;
  /** PATH to search for a `.js` shim. @defaultValue `process.env.PATH` */
  pathEnv?: string;
  /** Executable that runs a `.js` shim. @defaultValue `process.execPath` */
  execPath?: string;
  /** Whether `execPath` is the compiled CLI rather than `bun`. @defaultValue {@link isStandaloneBinary} */
  standalone?: boolean;
  /** Override filesystem lookup (tests). @defaultValue `existsSync` */
  exists?: (path: string) => boolean;
};

export type ResolvedBin = {
  command: string;
  args: string[];
  /** Extra environment variables the command needs. */
  env?: Record<string, string>;
};

/**
 * Resolves a command so `execFile`/`spawn` can run it without a shell.
 *
 * On Windows, `CreateProcess` cannot execute `.cmd` shims. If `{command}.js`
 * exists on PATH (the e2e mock layout), run it with Bun instead so flags
 * like `--version` are passed to the script rather than to Bun itself. In the
 * compiled CLI, `process.execPath` is the CLI: `BUN_BE_BUN=1` makes it act as
 * the `bun` CLI (bun.com/docs/compiler/executables).
 * For `.cmd` wrappers installed by npm, `cross-spawn` handles resolution.
 */
export function resolveBin(
  command: string,
  args: readonly string[],
  options: ResolveBinOptions = {},
): ResolvedBin {
  const platform = options.platform ?? process.platform;
  if (platform !== 'win32') {
    return { command, args: [...args] };
  }

  const pathEnv = options.pathEnv ?? process.env.PATH ?? process.env.Path ?? '';
  const exists = options.exists ?? existsSync;
  const execPath = options.execPath ?? process.execPath;

  for (const dir of pathEnv.split(delimiter)) {
    if (!dir) continue;
    const jsPath = join(dir, `${command}.js`);

    if (exists(jsPath)) {
      const standalone = options.standalone ?? isStandaloneBinary();
      return {
        command: execPath,
        args: [jsPath, ...args],
        ...(standalone ? { env: { BUN_BE_BUN: '1' } } : {}),
      };
    }
  }

  return { command, args: [...args] };
}

export function pathFromEnv(env?: NodeJS.ProcessEnv): string | undefined {
  if (!env) return undefined;
  return env.PATH ?? env.Path ?? env.path;
}

/** Whether `command` can be found on PATH (with any Windows executable extension). */
export function isOnPath(
  command: string,
  options: Pick<ResolveBinOptions, 'platform' | 'pathEnv' | 'exists'> = {},
): boolean {
  const platform = options.platform ?? process.platform;
  const pathEnv = options.pathEnv ?? process.env.PATH ?? process.env.Path ?? '';
  const exists = options.exists ?? existsSync;
  const names =
    platform === 'win32'
      ? ['', '.exe', '.cmd', '.bat', '.js'].map((ext) => `${command}${ext}`)
      : [command];

  return pathEnv
    .split(delimiter)
    .filter(Boolean)
    .some((dir) => names.some((name) => exists(join(dir, name))));
}
