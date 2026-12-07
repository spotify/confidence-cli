import { DEFAULT_IDE } from '@spotify-confidence/core';
import type { IdeId } from '@spotify-confidence/shared-kernel';

export function ideOrDefault(ide: IdeId | null): IdeId {
  return ide ?? DEFAULT_IDE;
}
