import { existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';

type PathLookupOptions = {
  /** Override `process.platform` (tests). @defaultValue `process.platform` */
  platform?: NodeJS.Platform;
  /** PATH to search. @defaultValue `process.env.PATH` */
  pathEnv?: string;
  /** Override filesystem lookup (tests). @defaultValue `existsSync` */
  exists?: (path: string) => boolean;
};

function pathFromEnv(env?: NodeJS.ProcessEnv): string | undefined {
  if (!env) return undefined;
  return env.PATH ?? env.Path ?? env.path;
}

/** Whether `command` can be found on PATH (with any Windows executable extension). */
export function isOnPath(command: string, options: PathLookupOptions = {}): boolean {
  const platform = options.platform ?? process.platform;
  const pathEnv = options.pathEnv ?? pathFromEnv(process.env) ?? '';
  const exists = options.exists ?? existsSync;
  const names =
    platform === 'win32'
      ? ['', '.exe', '.cmd', '.bat'].map((ext) => `${command}${ext}`)
      : [command];

  return pathEnv
    .split(delimiter)
    .filter(Boolean)
    .some((dir) => names.some((name) => exists(join(dir, name))));
}
