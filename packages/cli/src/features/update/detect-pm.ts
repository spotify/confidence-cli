import { isStandaloneBinary } from '@spotify-confidence/core';

/** How this copy of the CLI was installed: a package manager, an ephemeral runner, or a downloaded binary. */
export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun' | 'npx' | 'binary';

function fromInstallPath(scriptPath: string): PackageManager | undefined {
  if (scriptPath.includes('/pnpm/') || scriptPath.includes('\\pnpm\\')) return 'pnpm';
  if (scriptPath.includes('/yarn/') || scriptPath.includes('\\yarn\\')) return 'yarn';
  if (scriptPath.includes('/.bun/') || scriptPath.includes('\\.bun\\')) return 'bun';
  if (scriptPath.includes('/npm/') || scriptPath.includes('\\npm\\')) return 'npm';
  return undefined;
}

function isEphemeralRunner(): boolean {
  const userAgent = process.env.npm_config_user_agent ?? '';

  if (process.env.npm_command === 'exec' || userAgent.startsWith('npx/')) return true;
  if (process.env.npm_execpath?.includes('dlx')) return true;

  return false;
}

function installPath(): string {
  return isStandaloneBinary() ? process.execPath : (process.argv[1] ?? '');
}

export function detectPackageManager(): PackageManager {
  if (isEphemeralRunner()) return 'npx';

  const path = installPath();
  // npm installs put the binary under node_modules; anything else was downloaded (install.sh, a release).
  if (isStandaloneBinary() && !/[\\/]node_modules[\\/]/.test(path)) return 'binary';
  return fromInstallPath(path) ?? 'npm';
}
