import ora from 'ora';
import { execFile, isNewerVersion } from '@spotify-confidence/core';
import { CLI_PACKAGE_NAME } from '@spotify-confidence/shared-kernel';
import { CLI_VERSION } from '@meta';
import { fetchLatestVersion } from './registry.js';
import { message, markFailed } from '@output/index.js';
import { dryRunGuard } from '@utils/index.js';
import { detectPackageManager, type PackageManager } from './detect-pm.js';

const INSTALL_SCRIPT_URL =
  'https://raw.githubusercontent.com/spotify/confidence-cli/main/install.sh';
const RELEASES_URL = 'https://github.com/spotify/confidence-cli/releases';

const UPDATE_COMMANDS: Record<Exclude<PackageManager, 'npx' | 'binary'>, [string, string[]]> = {
  npm: ['npm', ['install', '-g', `${CLI_PACKAGE_NAME}@latest`]],
  pnpm: ['pnpm', ['add', '-g', `${CLI_PACKAGE_NAME}@latest`]],
  yarn: ['yarn', ['global', 'add', `${CLI_PACKAGE_NAME}@latest`]],
  bun: ['bun', ['install', '-g', `${CLI_PACKAGE_NAME}@latest`]],
};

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

  if (pm === 'binary') {
    message(
      `A newer version is available: v${CLI_VERSION} → v${latest}\n` +
        `Install it the way you installed this one:\n` +
        `  curl -fsSL ${INSTALL_SCRIPT_URL} | sh\n` +
        `Or download it from ${RELEASES_URL}`,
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

  const [cmd, args] = UPDATE_COMMANDS[pm];

  if (
    dryRunGuard(argv, {
      action: 'update',
      package: CLI_PACKAGE_NAME,
      from: CLI_VERSION,
      to: latest,
      command: `${cmd} ${args.join(' ')}`,
    })
  ) {
    return;
  }

  const updateSpinner = ora(`Updating ${CLI_PACKAGE_NAME} v${CLI_VERSION} → v${latest}...`).start();

  try {
    await execFile(cmd, args);
    updateSpinner.succeed(`Updated ${CLI_PACKAGE_NAME} v${CLI_VERSION} → v${latest}.`);
  } catch (err) {
    updateSpinner.fail('Update failed.');
    const msg = err instanceof Error ? err.message : String(err);
    markFailed(
      msg.includes('EACCES')
        ? `Permission denied. Fix your npm global prefix to avoid this:\n` +
            `  https://docs.npmjs.com/resolving-eacces-permissions-errors-when-installing-packages-globally`
        : `${cmd} ${args.join(' ')} failed: ${msg}`,
    );
  }
}
