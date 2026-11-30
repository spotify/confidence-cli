export type {
  IdeIntegration,
  McpConnectOpts,
  McpDisconnectOpts,
  OnboardingOpts,
  OnboardingCallbacks,
} from './types.js';

export { getIntegrations, getIntegration } from './registry.js';
export { ProcessExitError } from './errors.js';
export { normalizeStatusLine, extractCodeChanges } from './utils.js';

export { launchChatSession } from './chat.js';
export {
  type McpServer,
  type McpServerName,
  type McpServerStatus,
  type McpStatusMap,
  MCP_SERVERS,
  allServersConnected,
  getAvailableMcpServers,
  verifyMcpServer,
  loadMcpPreference,
  persistMcpPreference,
  clearMcpPreference,
} from './mcp/index.js';
export {
  detectInstalledPlugins,
  prepareIde,
  installPlugin,
  uninstallPlugin,
  updatePlugin,
  hasSkills,
  skillInvocation,
  referenceInstruction,
  followInstruction,
} from './skills/index.js';
