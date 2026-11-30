export function mcpToolName(server: string, tool: string): string {
  return `${server}:${tool}`;
}

export function skillInvocation(skill: string): string {
  return `$${skill}`;
}
