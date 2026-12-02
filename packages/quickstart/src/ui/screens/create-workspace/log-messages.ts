import type { LogMessage } from '../../lib/log-messages.js';

export function workspaceCreated(loginId: string, region: string): LogMessage {
  return { input: `Create workspace ${loginId}`, output: `Workspace ready (${region})` };
}
