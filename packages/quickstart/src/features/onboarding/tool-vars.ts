import type { IdeId } from '@spotify-confidence/shared-kernel';
import { getIntegration, type McpServerName } from '@spotify-confidence/core';

const SERVER_TOOLS = {
  FLAGS: {
    server: 'confidence-flags',
    tools: [
      'getIdentityInfo',
      'listClients',
      'createClient',
      'getClientSecret',
      'getContextSchema',
      'addContextField',
      'listFlags',
      'createFlag',
      'addTargetingRule',
      'resolveFlag',
      'listRecordingPolicies',
      'createRecordingPolicy',
      'getRecordingPolicy',
      'addRecordingRule',
      'setRecordingRuleEnabled',
    ],
  },
  DOCS: {
    server: 'confidence-docs',
    tools: ['searchDocumentation'],
  },
} as const satisfies Record<string, { server: McpServerName; tools: readonly string[] }>;

export function buildToolVars(ide: IdeId): Record<string, string> {
  const { mcpToolName } = getIntegration(ide);
  return Object.fromEntries(
    Object.entries(SERVER_TOOLS).flatMap(([prefix, { server, tools }]) =>
      tools.map((tool) => [`${prefix}_${tool}`, mcpToolName(server, tool)]),
    ),
  );
}
