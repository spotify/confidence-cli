import ora from 'ora';
import { execFile, isNewerVersion } from '@spotify-confidence/core';
import { CLI_PACKAGE_NAME, isWindows } from '@spotify-confidence/shared-kernel';
import { CLI_VERSION } from '@meta';
import { message, markFailed } from '@output/index.js';
import { dryRunGuard } from '@utils/index.js';
import { detectPackageManager, type PackageManager } from './detect-pm.js';
import { fetchLatestVersion } from './registry.js';

const INSTALL_SCRIPT_URL =
  'https://raw.githubusercontent.com/spotify/confidence-cli/main/install.sh';
const RELEASES_URL = 'https://github.com/spotify/confidence-cli/releases';

const UPDATE_COMMANDS: Record<
  Exclude<PackageManager, 'npx' | 'binary' | 'local'>,
  [string, string[]]
> = {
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
  const update = { action: 'update', package: CLI_PACKAGE_NAME, from: CLI_VERSION, to: latest };

  function manualUpdate(instructions: string): void {
    if (dryRunGuard(argv, { ...update, manual: true, instructions })) return;
    message(`A newer version is available: v${CLI_VERSION} → v${latest}\n${instructions}`);
  }

  if (pm === 'npx') {
    return manualUpdate(`Run \`npx ${CLI_PACKAGE_NAME}@latest\` to use the latest version.`);
  }

  if (pm === 'local') {
    return manualUpdate(`Update ${CLI_PACKAGE_NAME} with your project's package manager.`);
  }

  if (pm === 'binary') {
    return manualUpdate(
      isWindows
        ? `Download the Windows zip from ${RELEASES_URL} and replace ${process.execPath} after this command exits.`
        : `Download the binary from ${RELEASES_URL} and replace ${process.execPath}.\n` +
            `If you used install.sh, rerun it with the same CONFIDENCE_INSTALL_DIR:\n` +
            `  curl -fsSL ${INSTALL_SCRIPT_URL} | sh`,
    );
  }

  if (pm === 'yarn' && (await isYarnBerry())) {
    return manualUpdate(
      `Yarn Berry (v2+) does not support global installs. Reinstall with:\n` +
        `  npm install -g ${CLI_PACKAGE_NAME}@latest`,
    );
  }

  const [cmd, args] = UPDATE_COMMANDS[pm];
  const command = `${cmd} ${args.join(' ')}`;
  if (dryRunGuard(argv, { ...update, command })) return;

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
        : `${command} failed: ${msg}`,
    );
  }
}
