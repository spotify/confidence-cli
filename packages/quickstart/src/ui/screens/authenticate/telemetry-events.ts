import type { TelemetryEvent } from '@spotify-confidence/core';
import type { AuthMode } from '@spotify-confidence/shared-kernel';
import { AUTH_COPY } from '../../lib/auth-copy.js';

function resultStep(mode: AuthMode): string {
  return `${AUTH_COPY[mode].telemetryPrefix}.result`;
}

export function authCompleted(mode: AuthMode): TelemetryEvent {
  return { step: resultStep(mode), action: 'completed', sentiment: 'positive' };
}

export function authFailed(mode: AuthMode): TelemetryEvent {
  return { step: resultStep(mode), action: 'failed', sentiment: 'frustrated' };
}

export function authCancelled(mode: AuthMode): TelemetryEvent {
  return { step: resultStep(mode), action: 'aborted' };
}

export function authExistingConfirmed(): TelemetryEvent {
  return { step: 'authenticate.existing', action: 'confirmed' };
}

export function authBrowserStarted(mode: AuthMode): TelemetryEvent {
  return { step: `${AUTH_COPY[mode].telemetryPrefix}.browser`, action: 'started' };
}

export function authRetried(): TelemetryEvent {
  return { step: 'authenticate.retry', action: 'retried' };
}

export function authRefreshFailed(): TelemetryEvent {
  return { step: 'authenticate.refresh', action: 'failed', sentiment: 'frustrated' };
}

export function authQuit(): TelemetryEvent {
  return {
    step: 'authenticate.quit',
    action: 'quit',
    sentiment: 'frustrated',
    completion: 'done',
  };
}
