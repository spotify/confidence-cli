import ora from 'ora';
import { execFile, isNewerVersion } from '@spotify-confidence/core';
import { CLI_PACKAGE_NAME } from '@spotify-confidence/shared-kernel';
import { APP_NAME, CLI_VERSION } from '@meta';
import { fetchLatestVersion } from './registry.js';
import { message, markFailed } from '@output/index.js';
import { dryRunGuard } from '@utils/index.js';
import { detectPackageManager, type PackageManager } from './detect-pm.js';
import { ownInstalledVersion, ownNpmPrefix, ownPath } from './own-install.js';

const INSTALL_ARGS: Record<Exclude<PackageManager, 'npx'>, string[]> = {
  npm: ['install', '-g'],
  pnpm: ['add', '-g'],
  yarn: ['global', 'add'],
  bun: ['install', '-g'],
};

function installArgs(pm: Exclude<PackageManager, 'npx'>, version: string): string[] {
  // Not `@latest`: pnpm holds back new releases by default, so that can install an older version.
  const args = [...INSTALL_ARGS[pm], `${CLI_PACKAGE_NAME}@${version}`];
  // The npm on PATH may belong to another Node install, so name the prefix to update.
  const prefix = pm === 'npm' ? ownNpmPrefix() : undefined;
  return prefix ? [...args, '--prefix', prefix] : args;
}

async function isYarnBerry(): Promise<boolean> {
  try {
    const { stdout } = await execFile('yarn', ['--version']);
    const major = Number(stdout.trim().split('.')[0]);
    return major >= 2;
  } catch {
    return false;
  }
}

export async function runUpdate(argv: Record<string, unknown> = {}): Promise<void> {
  const spinner = ora('Checking for updates...').start();

  let latest: string;
  try {
    latest = await fetchLatestVersion();
  } catch {
    spinner.stop();
    markFailed('Could not reach the npm registry. Check your network connection and try again.');
    return;
  }

  if (!isNewerVersion(latest, CLI_VERSION)) {
    spinner.succeed(`Already up to date (v${CLI_VERSION}).`);
    return;
  }

  spinner.stop();

  const pm = detectPackageManager();

  if (pm === 'npx') {
    message(
      `A newer version is available: v${CLI_VERSION} → v${latest}\n` +
        `You're running via npx. Run \`npx ${CLI_PACKAGE_NAME}@latest\` to use the latest version.`,
    );
    return;
  }

  if (pm === 'yarn' && (await isYarnBerry())) {
    message(
      `A newer version is available: v${CLI_VERSION} → v${latest}\n` +
        `Yarn Berry (v2+) does not support global installs. Reinstall with:\n` +
        `  npm install -g ${CLI_PACKAGE_NAME}@latest`,
    );
    return;
  }

  const args = installArgs(pm, latest);

  if (
    dryRunGuard(argv, {
      action: 'update',
      package: CLI_PACKAGE_NAME,
      from: CLI_VERSION,
      to: latest,
      command: `${pm} ${args.join(' ')}`,
    })
  ) {
    return;
  }

  const updateSpinner = ora(`Updating ${CLI_PACKAGE_NAME} v${CLI_VERSION} → v${latest}...`).start();

  try {
    await execFile(pm, args);
    const installed = await ownInstalledVersion();
    if (installed === undefined) {
      updateSpinner.warn(
        `${pm} finished, but the new version couldn't be confirmed. Run \`${APP_NAME} --version\` to check it.`,
      );
      return;
    }
    if (installed !== latest) {
      updateSpinner.fail('Update failed.');
      markFailed(
        `${pm} finished, but this copy is v${installed}, not v${latest}: ${ownPath()}\n` +
          `It probably updated another install. Update this copy with the package manager that installed it, or remove it.`,
      );
      return;
    }
    updateSpinner.succeed(`Updated ${CLI_PACKAGE_NAME} v${CLI_VERSION} → v${latest}.`);
  } catch (err) {
    updateSpinner.fail('Update failed.');
    const msg = err instanceof Error ? err.message : String(err);
    markFailed(
      msg.includes('EACCES')
        ? `Permission denied. Fix your npm global prefix to avoid this:\n` +
            `  https://docs.npmjs.com/resolving-eacces-permissions-errors-when-installing-packages-globally`
        : `${pm} ${args.join(' ')} failed: ${msg}`,
    );
  }
}
