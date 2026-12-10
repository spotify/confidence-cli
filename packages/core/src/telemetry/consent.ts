import { ENV_VARS } from '@spotify-confidence/shared-kernel';
import { env, isCI } from '../system/env.js';

let optedOut = false;

export function isTelemetryEnabled(): boolean {
  if (optedOut) return false;

  const explicit = env(ENV_VARS.telemetry);
  if (explicit === 'true') return true;
  if (explicit === 'false') return false;

  if (isCI()) return false;
  if (env('NODE_ENV') === 'test' || env('NODE_ENV') === 'development') return false;

  return true;
}

export function optOutOfTelemetry(): void {
  optedOut = true;
}

export function resetTelemetryConsent(): void {
  optedOut = false;
}
