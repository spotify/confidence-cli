import type { IdeDefinition } from '../types.js';
import { launchChat } from './chat.js';
import { detectPlugin, installPlugin, updatePlugin, uninstallPlugin } from './plugins.js';
import { detectMcpStatuses, connectMcpServer, disconnectMcpServer } from './mcp/index.js';
import { runOnboarding } from './onboarding.js';
import { mcpToolName, skillInvocation } from './naming.js';
import { prepare } from './prepare.js';

export const codexIntegration: IdeDefinition = {
  id: 'codex',
  name: 'Codex',
  cliCommand: 'codex',
  cliInstallHint: 'npm install -g @openai/codex',
  mcpSignInHint:
    'Run `codex mcp login confidence-flags` (and the same for each Confidence server).',
  onboardingNeedsFullFsAccess: true,
  mcpToolName,
  skillInvocation,
  supportsPluginCli: true,

  launchChat,
  runOnboarding,
  prepare,
  detectPlugin,
  installPlugin,
  updatePlugin,
  uninstallPlugin,
  detectMcpStatuses,
  connectMcpServer,
  disconnectMcpServer,
};
