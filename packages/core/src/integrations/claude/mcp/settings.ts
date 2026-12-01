import { readJsonConfig, readOrCreateJsonConfig, writeJsonConfig } from '../../json-config.js';
import type { McpConnectOpts, McpDisconnectOpts } from '../../types.js';
import { mcpToolName } from '../naming.js';
import { localSettingsPath } from '../paths.js';

type ClaudePermissions = {
  allow?: string[];
  [key: string]: unknown;
};

type ClaudeSettings = {
  permissions?: ClaudePermissions;
  [key: string]: unknown;
};

export function allowMcpToolsInSettings(opts: McpConnectOpts): void {
  const settingsPath = localSettingsPath(opts.projectDir);
  const settings = readOrCreateJsonConfig<ClaudeSettings>(settingsPath);

  const permissions = settings.permissions ?? {};
  const allow = permissions.allow ?? [];
  const toolPattern = mcpToolName(opts.serverName, '*');

  if (!allow.includes(toolPattern)) {
    allow.push(toolPattern);
  }

  settings.permissions = { ...permissions, allow };

  writeJsonConfig(settingsPath, settings);
}

export function removeMcpToolsFromSettings(opts: McpDisconnectOpts): void {
  const settingsPath = localSettingsPath(opts.projectDir);
  const settings = readJsonConfig<ClaudeSettings>(settingsPath);
  if (!settings) return;

  const toolPattern = mcpToolName(opts.serverName, '*');
  if (settings.permissions?.allow) {
    settings.permissions.allow = settings.permissions.allow.filter((p) => p !== toolPattern);
  }

  writeJsonConfig(settingsPath, settings);
}
