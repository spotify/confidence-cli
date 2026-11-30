import { type TelemetryEvent } from '@spotify-confidence/core';
import type { ScreenId } from './session.js';

export function screenEntered(
  screen: ScreenId,
  completion: TelemetryEvent['completion'],
): TelemetryEvent {
  return { step: `${screen}.enter`, action: 'viewed', completion };
}
