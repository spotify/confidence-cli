import type { SkillName } from '../skills/const.js';

export function mcpToolName(server: string, tool: string): string {
  return `mcp__${server}__${tool}`;
}

export function skillInvocation(skill: SkillName): string {
  return `/${skill}`;
}

/** Permission rule in `.cursor/cli.json` that allows every tool of an MCP server. */
export function mcpPermissionRule(server: string): string {
  return `Mcp(${server}:*)`;
}
