import { mcpLoginCommandsHint } from '../mcp/servers.js';
import type { IdeDefinition } from '../types.js';
import { launchChat } from './chat.js';
import { GROK_CLI, GROK_INSTALL_HINT } from './cli.js';
import { detectMcpStatuses, connectMcpServer, disconnectMcpServer } from './mcp/index.js';
import { runOnboarding } from './onboarding.js';
import { detectPlugin, installPlugin, updatePlugin, uninstallPlugin } from './plugins.js';
import { mcpToolName, skillInvocation } from './naming.js';
import { prepare } from './prepare.js';

/** Grok Build (formerly Cursor), driven through its `grok` terminal CLI. */
export const grokIntegration: IdeDefinition = {
  id: 'grok',
  name: 'Grok Build',
  cliCommand: GROK_CLI,
  cliInstallHint: GROK_INSTALL_HINT,
  mcpSignInHint: mcpLoginCommandsHint('grok'),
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
