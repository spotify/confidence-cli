import { getConfigValue, getIntegrations, setConfigValue } from '@spotify-confidence/core';
import type { IdeId } from '@spotify-confidence/shared-kernel';

export const DEFAULT_IDE: IdeId = 'claude';

export function ideOrDefault(ide: IdeId | null): IdeId {
  return ide ?? DEFAULT_IDE;
}

function isIdeId(value: string): value is IdeId {
  return getIntegrations().some((i) => i.id === value);
}

export function readSavedIde(): IdeId | null {
  try {
    const saved = getConfigValue('ide');
    if (saved && isIdeId(saved)) return saved;
  } catch {
    // Unreadable config means no saved IDE.
  }
  return null;
}

export function saveIdeToConfig(ide: IdeId): void {
  try {
    setConfigValue('ide', ide);
  } catch {
    // Remembering the IDE is a convenience; failing to persist it is not an error.
  }
}
