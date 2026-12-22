import type { TelemetryEvent } from '@spotify-confidence/core';

const STEP = 'create-workspace.result';

export function workspaceCompleted(): TelemetryEvent {
  return { step: STEP, action: 'completed', sentiment: 'positive' };
}

export function existingWorkspaceSignedIn(): TelemetryEvent {
  return { step: STEP, action: 'signed-in-existing', sentiment: 'positive' };
}

export function workspaceFailed(): TelemetryEvent {
  return { step: STEP, action: 'failed', sentiment: 'frustrated' };
}

export function workspaceQuit(): TelemetryEvent {
  return {
    step: 'create-workspace.quit',
    action: 'quit',
    sentiment: 'frustrated',
    completion: 'done',
  };
}
