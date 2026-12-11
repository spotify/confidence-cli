import { existsSync } from 'node:fs';
import { noop } from '@spotify-confidence/shared-kernel';
import { execFile } from '../exec/exec.js';

export function openBrowser(url: string): void {
  const cmd =
    process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  execFile(cmd, args).catch(noop);
}

/** Whether a browser opened here would reach this machine's localhost callback. */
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

  // BROWSER=none is the common convention for "never open a browser" (CI, scripts, tests).
  if (env.BROWSER === 'none') return false;

  const remote = Boolean(
    env.SSH_CONNECTION || env.SSH_TTY || env.CODESPACES || env.REMOTE_CONTAINERS,
  );
  // WSL opens the Windows browser, which reaches WSL's localhost, without a Linux display.
  const noDisplay =
    platform === 'linux' && !env.DISPLAY && !env.WAYLAND_DISPLAY && !env.WSL_DISTRO_NAME;
  return !remote && !noDisplay && !exists('/.dockerenv');
}
