import { isOnPath } from '../../exec/resolve-bin.js';
import type { IdeIntegration } from '../types.js';
import { launchChat } from './chat.js';
import { detectPlugin, installPlugin, updatePlugin, uninstallPlugin } from './plugins.js';
import { detectMcpStatuses, connectMcpServer, disconnectMcpServer } from './mcp/index.js';
import { runOnboarding } from './onboarding.js';
import { mcpToolName, skillInvocation } from './naming.js';
import { prepare } from './prepare.js';

export const codexIntegration: IdeIntegration = {
  id: 'codex',
  name: 'Codex',
  cliCommand: 'codex',
  isCliInstalled: () => isOnPath('codex'),
  cliInstallHint: 'npm install -g @openai/codex',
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
