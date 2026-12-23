import { existsSync, realpathSync } from 'node:fs';
import { execFile } from '@spotify-confidence/core';
import { CLI_PACKAGE_NAME, isWindows } from '@spotify-confidence/shared-kernel';

/** How to update the running copy: a command to run, or instructions when we can't run one. */
export type UpdatePlan = { command: string; args: string[] } | { instructions: string };

/** How the running copy was started. Usually a link such as `/usr/local/bin/confidence`. */
export const startedFrom = () => process.argv[1] ?? '';

function realPath(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

function isEphemeral(): boolean {
  const { npm_command, npm_config_user_agent, npm_execpath } = process.env;
  return (
    npm_command === 'exec' ||
    npm_config_user_agent?.startsWith('npx/') === true ||
    npm_execpath?.includes('dlx') === true
  );
}

async function isYarnBerry(): Promise<boolean> {
  try {
    const { stdout } = await execFile('yarn', ['--version']);
    return Number(stdout.trim().split('.')[0]) >= 2;
  } catch {
    return false;
  }
}

/**
 * The npm prefix a file is installed under, or undefined when it isn't in a global npm install.
 * npm puts global packages in `{prefix}/lib/node_modules`, or `{prefix}/node_modules` on Windows.
 */
function npmPrefix(file: string): string | undefined {
  const [prefix, packagePath] = file.split(/\/node_modules\/(.*)/s);
  if (!packagePath?.startsWith(`${CLI_PACKAGE_NAME}/`)) return undefined;
  if (prefix.endsWith('/lib')) return prefix.slice(0, -'/lib'.length);

  const isProject = existsSync(`${prefix}/package.json`);
  return isWindows && !isProject ? prefix : undefined;
}

export async function planUpdate(version: string): Promise<UpdatePlan> {
  if (isEphemeral()) {
    return {
      instructions: `You're running via npx. Run \`npx ${CLI_PACKAGE_NAME}@latest\` to use the latest version.`,
    };
  }

  const [started, real] = [startedFrom(), realPath(startedFrom())].map((path) =>
    path.replaceAll('\\', '/'),
  );
  const isIn = (folder: string) => started.includes(folder) || real.includes(folder);
  // Not `@latest`: pnpm holds back new releases by default, so that can install an older version.
  const target = `${CLI_PACKAGE_NAME}@${version}`;

  if (isIn('/pnpm/')) return { command: 'pnpm', args: ['add', '-g', target] };
  if (isIn('/.bun/')) return { command: 'bun', args: ['install', '-g', target] };
  if (isIn('/yarn/')) {
    if (await isYarnBerry()) {
      return {
        instructions:
          `Yarn Berry (v2+) does not support global installs. Reinstall with:\n` +
          `  npm install -g ${CLI_PACKAGE_NAME}@latest`,
      };
    }
    return { command: 'yarn', args: ['global', 'add', target] };
  }

  // The npm on PATH may belong to another Node install, so name the prefix to update.
  const prefix = npmPrefix(real);
  return {
    command: 'npm',
    args: ['install', '-g', target, ...(prefix ? ['--prefix', prefix] : [])],
  };
}

/** The version the running copy has on disk now, or undefined when it can't be run. */
export async function installedVersion(): Promise<string | undefined> {
  try {
    const { stdout } = await execFile(process.execPath, [
      startedFrom(),
      '--version',
      '--no-telemetry',
    ]);
    return stdout.trim();
  } catch {
    return undefined;
  }
}
