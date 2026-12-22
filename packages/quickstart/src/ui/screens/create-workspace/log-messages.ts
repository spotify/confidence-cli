import type { LogMessage } from '../../lib/log-messages.js';

export function workspaceCreated(loginId: string): LogMessage {
  return { input: 'Create workspace', output: `Workspace ${loginId} ready` };
}

export function workspaceExistingSignedIn(workspace: string): LogMessage {
  return { input: 'Sign in to existing workspace', output: `Signed in to ${workspace}` };
}
