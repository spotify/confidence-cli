import type { TelemetryEvent } from '@spotify-confidence/core';

export function onboardingCompleted(): TelemetryEvent {
  return {
    step: 'onboard-project.result',
    action: 'completed',
    completion: 'completing',
  };
}

export function onboardingFailed(): TelemetryEvent {
  return { step: 'onboard-project.result', action: 'failed' };
}

export function onboardingCancelled(): TelemetryEvent {
  return { step: 'onboard-project.cancel', action: 'cancelled' };
}

export function onboardingSkipped(): TelemetryEvent {
  return { step: 'onboard-project.skip', action: 'skipped', completion: 'completing' };
}

export function onboardingRetried(): TelemetryEvent {
  return { step: 'onboard-project.retry', action: 'retried' };
}

export function onboardingConfirmed(): TelemetryEvent {
  return { step: 'onboard-project.confirm', action: 'started' };
}

export function onboardingConfirmSkipped(): TelemetryEvent {
  return { step: 'onboard-project.confirm', action: 'skipped', completion: 'completing' };
}
