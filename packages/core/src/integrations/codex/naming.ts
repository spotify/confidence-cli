import type { SkillName } from '../skills/const.js';

export function mcpToolName(server: string, tool: string): string {
  return `${server}:${tool}`;
}

export function skillInvocation(skill: SkillName): string {
  return `$${skill}`;
}
