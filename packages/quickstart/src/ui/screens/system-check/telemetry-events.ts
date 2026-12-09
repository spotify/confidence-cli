import type { TelemetryEvent } from '@spotify-confidence/core';

export function systemCheckPassed(): TelemetryEvent {
  return { step: 'system-check.result', action: 'passed', sentiment: 'positive' };
}

export function systemCheckRetried(): TelemetryEvent {
  return { step: 'system-check.retry', action: 'retried' };
}

export function systemCheckQuit(): TelemetryEvent {
  return {
    step: 'system-check.quit',
    action: 'quit',
    sentiment: 'frustrated',
    completion: 'done',
  };
}

export function systemCheckContinuedWithWarnings(): TelemetryEvent {
  return { step: 'system-check.result', action: 'continued-with-warnings' };
}
