import { noop } from '@spotify-confidence/shared-kernel';
import { execFile } from '../exec/exec.js';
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
  execFile(cmd, args).catch(noop);
}
