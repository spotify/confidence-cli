import { existsSync } from 'node:fs';
import { noop } from '@spotify-confidence/shared-kernel';
import { execFile } from '../exec/exec.js';

export function openBrowser(url: string): void {
  const cmd =
    process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  execFile(cmd, args).catch(noop);
}

/**
 * False over SSH, in containers and dev containers, and on Linux without a display:
 * a browser there either can't open or runs on another machine, which can't reach
 * this machine's localhost callback.
 */
export function canOpenBrowser(
  opts: {
    env?: NodeJS.ProcessEnv;
    platform?: NodeJS.Platform;
    exists?: (path: string) => boolean;
  } = {},
): boolean {
  const env = opts.env ?? process.env;
  const platform = opts.platform ?? process.platform;
  const exists = opts.exists ?? existsSync;

  const remote = Boolean(
    env.SSH_CONNECTION || env.SSH_TTY || env.CODESPACES || env.REMOTE_CONTAINERS,
  );
  // WSL opens the Windows browser, which reaches WSL's localhost, without a Linux display.
  const noDisplay =
    platform === 'linux' && !env.DISPLAY && !env.WAYLAND_DISPLAY && !env.WSL_DISTRO_NAME;
  return !remote && !noDisplay && !exists('/.dockerenv');
}
