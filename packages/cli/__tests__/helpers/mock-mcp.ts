import type { CallToolResult } from '@spotify-confidence/core';

export const mockMcpCallTool = vi.fn<(...args: unknown[]) => Promise<CallToolResult>>();

/** `vi.mock('@spotify-confidence/core', mockCoreMcp)` — stubs only the MCP network call. */
export async function mockCoreMcp(
  importOriginal: () => Promise<typeof import('@spotify-confidence/core')>,
) {
  const actual = await importOriginal();
  return {
    ...actual,
    mcpCallTool: (...args: unknown[]) => mockMcpCallTool(...args),
  };
}
