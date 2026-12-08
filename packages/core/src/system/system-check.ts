import { execFile } from '../exec/exec.js';
import { isOnPath } from '../exec/resolve-bin.js';
import { extractVersionString } from '../utils/semver.js';
import type { CheckResult } from './check-result.js';

const GIT_PURPOSE =
  'Recommended. Lets your coding agent track the changes it makes, and helps detect MCPs you already installed.';

const LINUX_GIT_INSTALLERS: ReadonlyArray<readonly [bin: string, command: string]> = [
  ['apt-get', 'sudo apt-get install -y git'],
  ['dnf', 'sudo dnf install -y git'],
  ['yum', 'sudo yum install -y git'],
  ['apk', 'apk add git'],
  ['pacman', 'sudo pacman -S git'],
  ['zypper', 'sudo zypper install git'],
];

async function run(cmd: string, args: string[]): Promise<string> {
  const { stdout } = await execFile(cmd, args, { timeout: 5000 });
  return stdout.trim();
}

/**
 * The command that installs Git on this machine. Printed for the user to run,
 * never run by the CLI: most installers need sudo or open a system dialog.
 */
export function gitInstallHint(
  opts: { platform?: NodeJS.Platform; onPath?: (bin: string) => boolean } = {},
): string | undefined {
  const platform = opts.platform ?? process.platform;
  const onPath = opts.onPath ?? ((bin: string) => isOnPath(bin));

  switch (platform) {
    case 'darwin':
      return onPath('brew') ? 'brew install git' : 'xcode-select --install';
    case 'win32':
      return 'winget install --id Git.Git -e --source winget';
    default:
      return LINUX_GIT_INSTALLERS.find(([bin]) => onPath(bin))?.[1];
  }
}

export async function checkNode(): Promise<CheckResult> {
  try {
    const version = await run('node', ['--version']);
    return { name: 'Node.js', found: true, version };
  } catch {
    return { name: 'Node.js', found: false };
  }
}

export async function checkGit(): Promise<CheckResult> {
  const base = { name: 'Git', optional: true, purpose: GIT_PURPOSE };
  try {
    const version = await run('git', ['--version']);
    return { ...base, found: true, version: extractVersionString(version) ?? version };
  } catch {
    return { ...base, found: false, installHint: gitInstallHint() };
  }
}

export async function runAllChecks(): Promise<CheckResult[]> {
  return Promise.all([checkNode(), checkGit()]);
}
