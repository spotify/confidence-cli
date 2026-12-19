import { existsSync } from 'node:fs';
import { spawn } from '../exec/exec.js';
import { env } from './env.js';

/**
 * Opens `url` in the default browser, unless `BROWSER=none` (the convention for
 * "don't open one", which tests and headless environments set).
 */
export function openBrowser(url: string): void {
  if (env('BROWSER') === 'none') return;
  const cmd =
    process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  try {
    spawn(cmd, args, { stdout: 'ignore', stderr: 'ignore' }).unref();
  } catch {
    // No launcher installed: the link is on screen to open by hand.
  }
}

export function canOpenBrowser(): boolean {
  const env = process.env;
  // BROWSER=none is the common convention for "never open a browser" (CI, scripts, tests).
  if (env.BROWSER === 'none') return false;

  const remote = Boolean(
    env.SSH_CONNECTION || env.SSH_TTY || env.CODESPACES || env.REMOTE_CONTAINERS,
  );
  // WSL can open the Windows browser without a Linux display.
  const noDisplay =
    process.platform === 'linux' && !env.DISPLAY && !env.WAYLAND_DISPLAY && !env.WSL_DISTRO_NAME;
  return !remote && !noDisplay && !existsSync('/.dockerenv');
}
