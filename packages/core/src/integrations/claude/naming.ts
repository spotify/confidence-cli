import type { SkillName } from '../skills/const.js';
import { PLUGIN_NAME } from '../../constants.js';

export function mcpToolName(server: string, tool: string): string {
  return `mcp__${server}__${tool}`;
}

export function skillInvocation(skill: SkillName): string {
  return `/${PLUGIN_NAME}:${skill}`;
}
