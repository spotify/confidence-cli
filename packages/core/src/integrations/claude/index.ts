import type { IdeDefinition } from '../types.js';
import { launchChat } from './chat.js';
import { detectPlugin, installPlugin, updatePlugin, uninstallPlugin } from './plugins.js';
import { detectMcpStatuses, connectMcpServer, disconnectMcpServer } from './mcp/index.js';
import { runOnboarding } from './onboarding.js';
import { mcpToolName, skillInvocation } from './naming.js';
import { prepare } from './prepare.js';

export const claudeIntegration: IdeDefinition = {
  id: 'claude',
  name: 'Claude Code',
  cliCommand: 'claude',
  cliInstallHint: 'curl -fsSL https://claude.ai/install.sh | bash',
  mcpSignInHint: 'In Claude Code, run /mcp, pick each Confidence server and choose Authenticate.',
  onboardingNeedsFullFsAccess: false,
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
