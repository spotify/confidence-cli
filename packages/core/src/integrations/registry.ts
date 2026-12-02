import type { IdeId } from '@spotify-confidence/shared-kernel';
import { getConfigValue } from '../config/config.js';
import { isOnPath } from '../exec/resolve-bin.js';
import type { IdeDefinition, IdeIntegration } from './types.js';
import { claudeIntegration } from './claude/index.js';
import { cursorIntegration } from './cursor/index.js';
import { codexIntegration } from './codex/index.js';
import { grokIntegration } from './grok/index.js';

const DEFINITIONS: IdeDefinition[] = [
  claudeIntegration,
  cursorIntegration,
  codexIntegration,
  grokIntegration,
];

function complete(definition: IdeDefinition): IdeIntegration {
  const successor = DEFINITIONS.find((d) => d.id === definition.supersededBy);
  return {
    ...definition,
    isCliInstalled: () => isOnPath(definition.cliCommand),
    label: successor ? `${definition.name} (now ${successor.name})` : definition.name,
  };
}

const INTEGRATIONS: IdeIntegration[] = DEFINITIONS.map(complete);

export const DEFAULT_IDE: IdeId = 'claude';

export function getIntegrations(): IdeIntegration[] {
  return INTEGRATIONS;
}

export function getIntegration(id: IdeId): IdeIntegration {
  const integration = INTEGRATIONS.find((i) => i.id === id);
  if (!integration) throw new Error(`Unknown IDE: ${id}`);
  return integration;
}

/** Every IDE `--ide` accepts, superseded ones included, so existing scripts keep working. */
export function getIdeIds(): IdeId[] {
  return INTEGRATIONS.map((i) => i.id);
}

export function isIdeId(value: string): value is IdeId {
  return INTEGRATIONS.some((i) => i.id === value);
}

/** The IDE remembered in the CLI config, or null when none (or an unknown one) is saved. */
export function readSavedIde(): IdeId | null {
  try {
    const saved = getConfigValue('ide');
    if (saved && isIdeId(saved)) return saved;
  } catch {
    // Unreadable config means no saved IDE.
  }
  return null;
}

/**
 * The IDEs to offer in pickers: every IDE except a superseded one, which stays only for
 * people still using it: it is in `inUse` (e.g. it has the Confidence plugin), it is their
 * saved choice, or only its CLI is installed.
 */
export function getOfferedIntegrations(inUse: readonly IdeId[] = []): IdeIntegration[] {
  const savedIde = readSavedIde();
  return INTEGRATIONS.filter(
    (i) =>
      !i.supersededBy ||
      inUse.includes(i.id) ||
      i.id === savedIde ||
      (i.isCliInstalled() && !getIntegration(i.supersededBy).isCliInstalled()),
  );
}
