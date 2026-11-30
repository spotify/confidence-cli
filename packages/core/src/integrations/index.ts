export type {
  IdeIntegration,
  McpConnectOpts,
  McpDisconnectOpts,
  OnboardingOpts,
  OnboardingCallbacks,
} from './types.js';

export { DEFAULT_IDE, getIntegrations, getIntegration, isIdeId, readSavedIde } from './registry.js';
export { ProcessExitError } from './errors.js';
export { extractCodeChanges } from './utils.js';

export { launchChatSession, type ChatSessionOpts } from './chat.js';
export {
  type McpServer,
  type McpServerName,
  type McpServerStatus,
  type McpStatusMap,
  MCP_SERVER_NAMES,
  allServersConnected,
  getMcpServer,
  getMcpServers,
  verifyMcpServer,
  loadMcpPreference,
  persistMcpPreference,
  clearMcpPreference,
  type McpPreference,
} from './mcp/index.js';
export {
  detectInstalledPlugins,
  installPlugin,
  uninstallPlugin,
  updatePlugin,
  hasSkills,
  SKILL_NAMES,
  type SkillName,
  WAREHOUSE_TYPES,
  warehouseSkillName,
  type WarehouseType,
  referenceInstruction,
  followInstruction,
} from './skills/index.js';
