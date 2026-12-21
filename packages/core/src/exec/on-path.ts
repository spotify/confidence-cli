import { existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';

const WINDOWS_EXTENSIONS = ['', '.exe', '.cmd', '.bat'];

/** Whether `command` can be found on PATH (with any Windows executable extension). */
export function isOnPath(command: string): boolean {
  const pathEnv = process.env.PATH ?? process.env.Path ?? process.env.path ?? '';
  const names =
    process.platform === 'win32' ? WINDOWS_EXTENSIONS.map((ext) => `${command}${ext}`) : [command];

  return pathEnv
    .split(delimiter)
    .filter(Boolean)
    .some((dir) => names.some((name) => existsSync(join(dir, name))));
}
