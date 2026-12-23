import { existsSync } from 'node:fs';
import { noop } from '@spotify-confidence/shared-kernel';
import { spawn } from '../exec/exec.js';

export function openBrowser(url: string): void {
  const cmd =
    process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  const child = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true });
  child.on('error', noop);
  child.unref();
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
