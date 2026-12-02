import { PLUGIN_REPO_URL } from '@spotify-confidence/shared-kernel';
import { execFile } from '../../exec/exec.js';
import { isBinaryMissing } from '../errors.js';

// Cursor's CLI can register the plugin marketplace but cannot install or update plugins
// yet (`supportsPluginCli: false`), so skills are delivered locally instead.

export function detectPlugin(_projectDir: string): Promise<boolean> {
  return Promise.resolve(false);
}

export async function installPlugin(projectDir: string): Promise<void> {
  await execFile('cursor', ['agent', 'plugin', 'marketplace', 'add', PLUGIN_REPO_URL], {
    cwd: projectDir,
  });
}

export function updatePlugin(_projectDir: string): Promise<void> {
  return Promise.resolve();
}

export async function uninstallPlugin(projectDir: string): Promise<void> {
  try {
    await execFile('cursor', ['agent', 'plugin', 'marketplace', 'remove', PLUGIN_REPO_URL], {
      cwd: projectDir,
    });
  } catch (err) {
    // Without the `cursor` CLI the marketplace was never registered.
    if (!isBinaryMissing(err)) throw err;
  }
}
