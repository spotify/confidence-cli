import { existsSync, realpathSync } from 'node:fs';
import { isStandaloneBinary } from '@spotify-confidence/core';

export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun' | 'npx' | 'binary' | 'local';

function installPath(): string {
  if (!isStandaloneBinary()) return process.argv[1] ?? '';
  try {
    return realpathSync(process.execPath);
  } catch {
    return process.execPath;
  }
}

export function detectPackageManager(): PackageManager {
  const path = installPath().replaceAll('\\', '/');
  const modules = path.search(/\/node_modules\//i);
  if (modules === -1 && isStandaloneBinary()) return 'binary';

  if (
    process.env.npm_command === 'exec' ||
    process.env.npm_config_user_agent?.startsWith('npx/') ||
    /[\\/]dlx[\\/]/i.test(process.env.npm_execpath ?? '') ||
    /\/(_npx|dlx|bunx-\d+-[^/]+|xfs-[^/]+\/dlx-[^/]+)\//i.test(path)
  ) {
    return 'npx';
  }

  // The first node_modules belongs to the install, even for nested platform packages.
  if (modules !== -1) {
    const root = path.slice(0, modules);
    const global =
      /\/(pnpm\/global(?:\/\d+)?|yarn\/(?:data\/)?global|\.bun\/install\/global|appdata\/roaming\/npm)$/i.test(
        root,
      );
    if (!global && existsSync(`${root}/package.json`)) return 'local';
  }

  if (/\/\.?pnpm\//i.test(path)) return 'pnpm';
  if (/\/yarn\//i.test(path)) return 'yarn';
  if (/\/\.bun\//i.test(path)) return 'bun';
  return 'npm';
}
