import { getIntegration, launchChatSession } from '@spotify-confidence/core';
import { ideOrDefault } from '../../lib/ide-config.js';
import type { WizardSession } from '../../lib/session.js';
import { buildChatPrompt } from './chat-prompt.js';

type ContinueInIdeInput = Pick<
  WizardSession,
  | 'ide'
  | 'projectDir'
  | 'authState'
  | 'codeChanges'
  | 'reportFile'
  | 'connectedMcps'
  | 'pluginTargets'
>;

export function continueInIde(session: ContinueInIdeInput): void {
  const ide = ideOrDefault(session.ide);
  launchChatSession({
    ide,
    systemPrompt: buildChatPrompt({
      codeChanges: session.codeChanges,
      reportFile: session.reportFile,
      connectedMcps: session.connectedMcps,
      pluginInstalled: session.pluginTargets.length > 0,
      skillInvocation: getIntegration(ide).skillInvocation,
    }),
    projectDir: session.projectDir,
    token: session.authState.token,
  });
}
