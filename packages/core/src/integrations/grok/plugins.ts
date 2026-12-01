import { PLUGIN_REPO_SLUG } from '@spotify-confidence/shared-kernel';
import { execFile } from '../../exec/exec.js';
import { PLUGIN_NAME } from '../../constants.js';
import { parseJson } from '../utils.js';
import { GROK_CLI, GROK_MARKETPLACE } from './cli.js';

type GrokPlugin = { name: string; status: string };
type GrokMarketplace = { name: string };

export async function detectPlugin(_projectDir: string): Promise<boolean> {
  const { stdout } = await execFile(GROK_CLI, ['plugin', 'list', '--json']);
  return (parseJson<GrokPlugin[]>(stdout) ?? []).some(
    (p) => p.name === PLUGIN_NAME && p.status === 'installed',
  );
}

async function hasMarketplace(): Promise<boolean> {
  const { stdout } = await execFile(GROK_CLI, ['plugin', 'marketplace', 'list', '--json']);
  return (parseJson<GrokMarketplace[]>(stdout) ?? []).some((m) => m.name === GROK_MARKETPLACE);
}

export async function installPlugin(_projectDir: string): Promise<void> {
  // Adding a marketplace that is already configured fails, so only add it once.
  if (!(await hasMarketplace())) {
    await execFile(GROK_CLI, ['plugin', 'marketplace', 'add', PLUGIN_REPO_SLUG]);
  }
  await execFile(GROK_CLI, ['plugin', 'install', `${PLUGIN_NAME}@${GROK_MARKETPLACE}`, '--trust']);
}

export async function updatePlugin(_projectDir: string): Promise<void> {
  // `plugin update` installs from the marketplace as last fetched, so refresh it first.
  await execFile(GROK_CLI, ['plugin', 'marketplace', 'update', GROK_MARKETPLACE]);
  await execFile(GROK_CLI, ['plugin', 'update', PLUGIN_NAME]);
}

export async function uninstallPlugin(_projectDir: string): Promise<void> {
  await execFile(GROK_CLI, ['plugin', 'uninstall', PLUGIN_NAME, '--confirm']);
}
