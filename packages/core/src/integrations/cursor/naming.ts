export function mcpToolName(server: string, tool: string): string {
  return `mcp__${server}__${tool}`;
}

export function skillInvocation(skill: string): string {
  return `/${skill}`;
}
