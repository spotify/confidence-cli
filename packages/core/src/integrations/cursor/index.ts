import type { IdeDefinition } from '../types.js';
import { launchChat } from './chat.js';
import { detectMcpStatuses, connectMcpServer, disconnectMcpServer } from './mcp/index.js';
import { runOnboarding } from './onboarding.js';
import { detectPlugin, installPlugin, updatePlugin, uninstallPlugin } from './plugins.js';
import { mcpToolName, skillInvocation } from './naming.js';
import { prepare } from './prepare.js';

export const cursorIntegration: IdeDefinition = {
  id: 'cursor',
  name: 'Cursor',
  cliCommand: 'cursor',
  cliInstallHint: `In Cursor, open the Command Palette and run "Shell Command: Install 'cursor' command"`,
  mcpSignInHint: 'In Cursor, open Settings → MCP and click Login next to each Confidence server.',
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
