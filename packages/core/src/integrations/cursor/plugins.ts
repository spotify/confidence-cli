import { PLUGIN_REPO_URL } from '@spotify-confidence/shared-kernel';
import { execFile } from '../../exec/exec.js';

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

export function uninstallPlugin(_projectDir: string): Promise<void> {
  return Promise.resolve();
}
