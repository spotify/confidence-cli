import { ENV_VARS } from '@spotify-confidence/shared-kernel';
import { env, isCI } from '../system/env.js';

let optedOut = false;

export type TelemetryMode = 'off' | 'send' | 'log';

export function telemetryMode(): TelemetryMode {
  const doNotTrack = env('DO_NOT_TRACK');
  if (optedOut || doNotTrack === '1' || doNotTrack === 'true') return 'off';

  const explicit = env(ENV_VARS.telemetry);
  if (explicit === 'log') return 'log';
  if (explicit === 'true') return 'send';
  if (explicit === 'false') return 'off';

  if (isCI()) return 'off';
  if (env('NODE_ENV') === 'test' || env('NODE_ENV') === 'development') return 'off';

  return 'send';
}

export function isTelemetryEnabled(): boolean {
  return telemetryMode() !== 'off';
}

export function optOutOfTelemetry(): void {
  optedOut = true;
}

export function resetTelemetryConsent(): void {
  optedOut = false;
}
