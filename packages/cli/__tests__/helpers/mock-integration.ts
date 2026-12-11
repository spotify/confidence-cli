import type { IdeIntegration } from '@spotify-confidence/core';

export function createMockIntegration(overrides?: Partial<IdeIntegration>): IdeIntegration {
  return {
    id: 'claude',
    name: 'Claude Code',
    label: 'Claude Code',
    cliCommand: 'claude',
    isCliInstalled: vi.fn().mockReturnValue(true),
    mcpSignInHint: 'run /mcp',
    cliInstallHint: 'install claude',
    onboardingNeedsFullFsAccess: false,
    mcpToolName: (server, tool) => `mcp__${server}__${tool}`,
    skillInvocation: (skill) => `/confidence:${skill}`,
    supportsPluginCli: true,
    launchChat: vi.fn(),
    runOnboarding: vi.fn().mockReturnValue(null),
    prepare: vi.fn().mockResolvedValue(undefined),
    detectPlugin: vi.fn().mockResolvedValue(false),
    installPlugin: vi.fn().mockResolvedValue(undefined),
    updatePlugin: vi.fn().mockResolvedValue(undefined),
    uninstallPlugin: vi.fn().mockResolvedValue(undefined),
    detectMcpStatuses: vi.fn().mockResolvedValue({}),
    connectMcpServer: vi.fn().mockResolvedValue(undefined),
    disconnectMcpServer: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}
