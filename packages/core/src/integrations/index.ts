export type { IdeIntegration, McpConnectOpts } from './types.js';

export {
  DEFAULT_IDE,
  getIntegrations,
  getIntegration,
  getIdeIds,
  getOfferedIntegrations,
  isIdeId,
  readSavedIde,
} from './registry.js';
export { ProcessExitError } from './errors.js';
export { extractCodeChanges } from './utils.js';

export {
  type McpServer,
  type McpServerName,
  type McpServerStatus,
  type McpStatusMap,
  MCP_SERVER_NAMES,
  allServersInstalled,
  serversWithStatus,
  getMcpServer,
  getMcpServers,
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
  type SkillDelivery,
  hasSkills,
  SKILL_NAMES,
  type SkillName,
  WAREHOUSE_TYPES,
  warehouseSkillName,
  type WarehouseType,
  referenceInstruction,
  followInstruction,
} from './skills/index.js';
