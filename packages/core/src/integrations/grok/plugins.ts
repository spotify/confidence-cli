import { PLUGIN_REPO_SLUG } from '@spotify-confidence/shared-kernel';
import { execFile } from '../../exec/exec.js';
import { PLUGIN_NAME } from '../../constants.js';
import { parseJson } from '../utils.js';
import { GROK_CLI } from './cli.js';

// Shapes of `grok plugin list --json` and `grok plugin marketplace list --json`, as
// grok 1.0.97 prints them; the user guide doesn't document the JSON.
type GrokPlugin = { name: string; status: string };
type GrokMarketplace = { name: string; source?: { url?: string } };

export async function detectPlugin(_projectDir: string): Promise<boolean> {
  const { stdout } = await execFile(GROK_CLI, ['plugin', 'list', '--json']);
  return (parseJson<GrokPlugin[]>(stdout) ?? []).some(
    (p) => p.name === PLUGIN_NAME && p.status === 'installed',
  );
}

/** The name Grok gave the Confidence marketplace, found by its source repository. */
async function findMarketplace(): Promise<string | undefined> {
  const { stdout } = await execFile(GROK_CLI, ['plugin', 'marketplace', 'list', '--json']);
  return (parseJson<GrokMarketplace[]>(stdout) ?? []).find((m) =>
    m.source?.url?.includes(PLUGIN_REPO_SLUG),
  )?.name;
}

async function ensureMarketplace(): Promise<string> {
  const existing = await findMarketplace();
  if (existing) return existing;

  // Adding a marketplace that is already configured fails, so only add a missing one.
  await execFile(GROK_CLI, ['plugin', 'marketplace', 'add', PLUGIN_REPO_SLUG]);
  const added = await findMarketplace();
  if (!added) throw new Error(`Grok did not register the ${PLUGIN_REPO_SLUG} marketplace`);
  return added;
}

export async function installPlugin(_projectDir: string): Promise<void> {
  const marketplace = await ensureMarketplace();
  await execFile(GROK_CLI, ['plugin', 'install', `${PLUGIN_NAME}@${marketplace}`, '--trust']);
}

export async function updatePlugin(_projectDir: string): Promise<void> {
  // `plugin update` installs from the marketplace as last fetched, so refresh it first.
  await execFile(GROK_CLI, ['plugin', 'marketplace', 'update', await ensureMarketplace()]);
  await execFile(GROK_CLI, ['plugin', 'update', PLUGIN_NAME]);
}

export async function uninstallPlugin(_projectDir: string): Promise<void> {
  await execFile(GROK_CLI, ['plugin', 'uninstall', PLUGIN_NAME, '--confirm']);
}
