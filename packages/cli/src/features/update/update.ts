import ora from 'ora';
import { execFile, isNewerVersion } from '@spotify-confidence/core';
import { CLI_PACKAGE_NAME } from '@spotify-confidence/shared-kernel';
import { APP_NAME, CLI_VERSION } from '@meta';
import { fetchLatestVersion } from './registry.js';
import { message, markFailed } from '@output/index.js';
import { dryRunGuard } from '@utils/index.js';
import { installedVersion, planUpdate, startedFrom } from './install.js';

function installFailure(commandLine: string, err: unknown): string {
  const reason = err instanceof Error ? err.message : String(err);
  return reason.includes('EACCES')
    ? `Permission denied. Fix your npm global prefix to avoid this:\n` +
        `  https://docs.npmjs.com/resolving-eacces-permissions-errors-when-installing-packages-globally`
    : `${commandLine} failed: ${reason}`;
}

export async function runUpdate(argv: Record<string, unknown> = {}): Promise<void> {
  const check = ora('Checking for updates...').start();

  let latest: string;
  try {
    latest = await fetchLatestVersion();
  } catch {
    check.stop();
    markFailed('Could not reach the npm registry. Check your network connection and try again.');
    return;
  }

  if (!isNewerVersion(latest, CLI_VERSION)) {
    check.succeed(`Already up to date (v${CLI_VERSION}).`);
    return;
  }

  check.stop();

  const plan = await planUpdate(latest);

  if ('instructions' in plan) {
    message(`A newer version is available: v${CLI_VERSION} → v${latest}\n${plan.instructions}`);
    return;
  }

  const { command, args } = plan;
  const commandLine = [command, ...args].join(' ');

  if (
    dryRunGuard(argv, {
      action: 'update',
      package: CLI_PACKAGE_NAME,
      from: CLI_VERSION,
      to: latest,
      command: commandLine,
    })
  ) {
    return;
  }

  const progress = ora(`Updating ${CLI_PACKAGE_NAME} v${CLI_VERSION} → v${latest}...`).start();
  const fail = (reason: string) => {
    progress.fail('Update failed.');
    markFailed(reason);
  };

  try {
    await execFile(command, args);
  } catch (err) {
    fail(installFailure(commandLine, err));
    return;
  }

  const installed = await installedVersion();
  if (installed === latest) {
    progress.succeed(`Updated ${CLI_PACKAGE_NAME} v${CLI_VERSION} → v${latest}.`);
  } else if (installed === undefined) {
    progress.warn(
      `${command} finished, but the new version couldn't be confirmed. Run \`${APP_NAME} --version\` to check it.`,
    );
  } else {
    fail(
      `${command} finished, but this copy is v${installed}, not v${latest}: ${startedFrom()}\n` +
        `It probably updated another install. Update this copy with the package manager that installed it, or remove it.`,
    );
  }
}
