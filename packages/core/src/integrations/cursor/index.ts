import { isOnPath } from '../../exec/resolve-bin.js';
import type { IdeIntegration } from '../types.js';
import { launchChat } from './chat.js';
import { detectMcpStatuses, connectMcpServer, disconnectMcpServer } from './mcp/index.js';
import { runOnboarding } from './onboarding.js';
import { detectPlugin, installPlugin, updatePlugin, uninstallPlugin } from './plugins.js';
import { mcpToolName, skillInvocation } from './naming.js';
import { prepare } from './prepare.js';

export const cursorIntegration: IdeIntegration = {
  id: 'cursor',
  name: 'Cursor',
  cliCommand: 'cursor',
  isCliInstalled: () => isOnPath('cursor'),
  cliInstallHint: `In Cursor, open the Command Palette and run "Shell Command: Install 'cursor' command"`,
  supersededBy: 'grok',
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
