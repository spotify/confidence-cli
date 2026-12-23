import { existsSync, realpathSync } from 'node:fs';
import { execFile } from '@spotify-confidence/core';
import { CLI_PACKAGE_NAME, isWindows } from '@spotify-confidence/shared-kernel';

/** How this copy was started. Usually a link such as `/usr/local/bin/confidence`. */
export function ownPath(): string {
  return process.argv[1] ?? '';
}

function resolveLinks(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

/**
 * The npm prefix this copy is installed in, or undefined when it isn't a global npm install.
 * npm puts global packages in `{prefix}/lib/node_modules`, or `{prefix}/node_modules` on Windows.
 */
export function ownNpmPrefix(): string | undefined {
  const [prefix, packagePath] = resolveLinks(ownPath())
    .replaceAll('\\', '/')
    .split(/\/node_modules\/(.*)/s);
  if (!packagePath?.startsWith(`${CLI_PACKAGE_NAME}/`)) return undefined;
  if (prefix.endsWith('/lib')) return prefix.slice(0, -'/lib'.length);

  const isProject = existsSync(`${prefix}/package.json`);
  return isWindows && !isProject ? prefix : undefined;
}

/** The version this copy has on disk now, or undefined when it can't be run. */
export async function ownInstalledVersion(): Promise<string | undefined> {
  try {
    const { stdout } = await execFile(process.execPath, [ownPath(), '--version', '--no-telemetry']);
    return stdout.trim();
  } catch {
    return undefined;
  }
}
