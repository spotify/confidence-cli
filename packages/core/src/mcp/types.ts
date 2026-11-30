import type { McpServerName } from '../integrations/mcp/servers.js';

export type McpClientOptions = {
  server: McpServerName;
  token: string;
  clientVersion?: string;
};
