import type { LogMessage } from '../../lib/log-messages.js';

export function workspaceCreated(loginId: string): LogMessage {
  return { input: 'Create workspace', output: `Workspace ${loginId} ready` };
}
