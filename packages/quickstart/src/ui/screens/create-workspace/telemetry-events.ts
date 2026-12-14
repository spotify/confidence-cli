import type { TelemetryEvent } from '@spotify-confidence/core';

const STEP = 'create-workspace.result';

export function workspaceCompleted(): TelemetryEvent {
  return { step: STEP, action: 'completed' };
}

export function workspaceFailed(): TelemetryEvent {
  return { step: STEP, action: 'failed' };
}

export function workspaceQuit(): TelemetryEvent {
  return {
    step: 'create-workspace.quit',
    action: 'quit',
    completion: 'done',
  };
}
