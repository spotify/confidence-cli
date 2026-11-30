import { DEFAULT_IDE, setConfigValue } from '@spotify-confidence/core';
import type { IdeId } from '@spotify-confidence/shared-kernel';

export function ideOrDefault(ide: IdeId | null): IdeId {
  return ide ?? DEFAULT_IDE;
}

export function saveIdeToConfig(ide: IdeId): void {
  try {
    setConfigValue('ide', ide);
  } catch {
    // Remembering the IDE is a convenience; failing to persist it is not an error.
  }
}
