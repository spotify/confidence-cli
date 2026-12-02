import type { IdeId, PluginScope } from '@spotify-confidence/shared-kernel';
import { getIntegration, getIntegrations } from '../registry.js';
import type { IdeIntegration } from '../types.js';
import { downloadSkills, getSkillsDir, removeSkills } from './local.js';
import { cliFailed } from './telemetry.js';

export async function detectInstalledPlugins(projectDir: string): Promise<IdeId[]> {
  const results = await Promise.all(
    getIntegrations().map(async (i) => ((await i.detectPlugin(projectDir)) ? i.id : null)),
  );
  return results.filter((id): id is IdeId => id !== null);
}

/** Skills that could not be downloaded; the rest were installed. */
export type SkillDelivery = { missingSkills: string[] };

export function installPlugin(
  ide: IdeId,
  projectDir: string,
  scope?: PluginScope,
): Promise<SkillDelivery> {
  const integration = getIntegration(ide);
  return deliverSkills({
    step: 'install',
    integration,
    // Runs even without plugin CLI support: it prepares the IDE (e.g. registers the marketplace).
    cliOp: () => integration.installPlugin(projectDir, scope),
    forceDownload: false,
  });
}

export function updatePlugin(
  ide: IdeId,
  projectDir: string,
  scope?: PluginScope,
): Promise<SkillDelivery> {
  const integration = getIntegration(ide);
  return deliverSkills({
    step: 'update',
    integration,
    cliOp: integration.supportsPluginCli
      ? () => integration.updatePlugin(projectDir, scope)
      : undefined,
    forceDownload: true,
  });
}

export async function uninstallPlugin(
  ide: IdeId,
  projectDir: string,
  scope?: PluginScope,
): Promise<void> {
  const integration = getIntegration(ide);

  let cliError: unknown;
  // Without plugin CLI support there is nothing to detect, but uninstall still undoes
  // what install prepared (e.g. Cursor's marketplace registration).
  if (!integration.supportsPluginCli || (await integration.detectPlugin(projectDir))) {
    try {
      await integration.uninstallPlugin(projectDir, scope);
    } catch (err) {
      cliFailed('uninstall', ide);
      cliError = err;
    }
  }

  const others = await detectInstalledPlugins(projectDir);
  if (others.length === 0) {
    await removeSkills(getSkillsDir());
  }

  if (cliError) throw cliError;
}

/**
 * Runs the IDE CLI step alongside the local skills download. Either one succeeding is
 * enough; the CLI only counts when the IDE can install the plugin through it.
 */
async function deliverSkills(opts: {
  step: 'install' | 'update';
  integration: IdeIntegration;
  cliOp?: () => Promise<void>;
  forceDownload: boolean;
}): Promise<SkillDelivery> {
  const { step, integration } = opts;
  const [cliResult, localResult] = await Promise.allSettled([
    opts.cliOp?.(),
    downloadSkills(getSkillsDir(), opts.forceDownload),
  ]);

  const cliOk = cliResult.status === 'fulfilled';
  const localOk = localResult.status === 'fulfilled';

  if (!cliOk) cliFailed(step, integration.id);
  if (localOk) return { missingSkills: localResult.value };
  if (cliOk && integration.supportsPluginCli) return { missingSkills: [] };

  throw cliOk ? localResult.reason : cliResult.reason;
}
