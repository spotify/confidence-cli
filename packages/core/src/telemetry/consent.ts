import { ENV_VARS } from '@spotify-confidence/shared-kernel';
import { getConfigValue, setConfigValue } from '../config/config.js';
import { env, isCI } from '../system/env.js';

/** The setting that turned telemetry on or off. */
export type TelemetryReason =
  'do-not-track' | 'flag' | 'environment' | 'saved-setting' | 'ci' | 'development' | 'default';

export type TelemetryStatus = { enabled: boolean; reason: TelemetryReason };

const UNSET = new Set(['', '0', 'false', 'no', 'off']);

let optedOut = false;

/** `DO_NOT_TRACK=1` (https://donottrack.sh), the terminal's Global Privacy Control. */
function doNotTrack(): boolean {
  const value = env(ENV_VARS.doNotTrack);
  return value !== undefined && !UNSET.has(value.trim().toLowerCase());
}

function savedPreference(): boolean | undefined {
  const value = getConfigValue('telemetry');
  return value === undefined ? undefined : value === 'true';
}

/**
 * The first setting that applies wins: `DO_NOT_TRACK`, `--no-telemetry`, `CONFIDENCE_TELEMETRY`,
 * off in development and tests, the saved setting (`confidence telemetry enable|disable`),
 * off in CI, then on.
 */
export function telemetryStatus(): TelemetryStatus {
  if (doNotTrack()) return { enabled: false, reason: 'do-not-track' };
  if (optedOut) return { enabled: false, reason: 'flag' };

  const explicit = env(ENV_VARS.telemetry);
  if (explicit === 'true') return { enabled: true, reason: 'environment' };
  if (explicit === 'false') return { enabled: false, reason: 'environment' };

  if (env('NODE_ENV') === 'test' || env('NODE_ENV') === 'development') {
    return { enabled: false, reason: 'development' };
  }

  const saved = savedPreference();
  if (saved !== undefined) return { enabled: saved, reason: 'saved-setting' };

  if (isCI()) return { enabled: false, reason: 'ci' };

  return { enabled: true, reason: 'default' };
}

export function isTelemetryEnabled(): boolean {
  return telemetryStatus().enabled;
}

/** Saves the user's choice in the config file, so it applies to every later run. */
export function saveTelemetryPreference(enabled: boolean): void {
  setConfigValue('telemetry', String(enabled));
}

export function optOutOfTelemetry(): void {
  optedOut = true;
}

export function resetTelemetryConsent(): void {
  optedOut = false;
}
