import { resolve } from 'node:path';

export function stringArg(argv: Record<string, unknown>, name: string): string | undefined {
  return argv[name] as string | undefined;
}

export function resolveProjectDir(argv: Record<string, unknown>): string {
  const dir = stringArg(argv, 'dir');
  return dir ? resolve(dir) : process.cwd();
}
