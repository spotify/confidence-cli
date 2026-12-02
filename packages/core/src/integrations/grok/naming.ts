import type { SkillName } from '../skills/const.js';

/** Grok Build namespaces MCP tools as `<server>__<tool>`. */
export function mcpToolName(server: string, tool: string): string {
  return `${server}__${tool}`;
}

export function skillInvocation(skill: SkillName): string {
  return `/${skill}`;
}
