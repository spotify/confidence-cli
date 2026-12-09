import { isOnPath } from '../exec/resolve-bin.js';

const LINUX_GIT_INSTALLERS: ReadonlyArray<readonly [bin: string, command: string]> = [
  ['apt-get', 'sudo apt-get install -y git'],
  ['dnf', 'sudo dnf install -y git'],
  ['yum', 'sudo yum install -y git'],
  ['apk', 'apk add git'],
  ['pacman', 'sudo pacman -S git'],
  ['zypper', 'sudo zypper install git'],
];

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
