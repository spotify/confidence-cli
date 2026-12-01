import { isOnPath } from '../../exec/resolve-bin.js';
import type { IdeIntegration } from '../types.js';
import { launchChat } from './chat.js';
import { GROK_INSTALL_HINT } from './install.js';
import { detectMcpStatuses, connectMcpServer, disconnectMcpServer } from './mcp/index.js';
import { runOnboarding } from './onboarding.js';
import { detectPlugin, installPlugin, updatePlugin, uninstallPlugin } from './plugins.js';
import { mcpToolName, skillInvocation } from './naming.js';
import { prepare } from './prepare.js';

/** Grok Build (formerly Cursor), driven through its `grok` terminal CLI. */
export const grokIntegration: IdeIntegration = {
  id: 'grok',
  name: 'Grok Build',
  cliCommand: 'grok',
  isCliInstalled: () => isOnPath('grok'),
  cliInstallHint: GROK_INSTALL_HINT,
  onboardingNeedsFullFsAccess: true,
  mcpToolName,
  skillInvocation,
  supportsPluginCli: false,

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
