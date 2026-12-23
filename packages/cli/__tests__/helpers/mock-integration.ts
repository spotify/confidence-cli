import { mock } from 'bun:test';
import type { IdeIntegration } from '@spotify-confidence/core';

export function createMockIntegration(overrides?: Partial<IdeIntegration>): IdeIntegration {
  return {
    id: 'claude',
    name: 'Claude Code',
    label: 'Claude Code',
    cliCommand: 'claude',
    isCliInstalled: mock().mockReturnValue(true),
    cliInstallHint: 'install claude',
    onboardingNeedsFullFsAccess: false,
    mcpToolName: (server, tool) => `mcp__${server}__${tool}`,
    skillInvocation: (skill) => `/confidence:${skill}`,
    supportsPluginCli: true,
    launchChat: mock(),
    runOnboarding: mock().mockReturnValue(null),
    prepare: mock().mockResolvedValue(undefined),
    detectPlugin: mock().mockResolvedValue(false),
    installPlugin: mock().mockResolvedValue(undefined),
    updatePlugin: mock().mockResolvedValue(undefined),
    uninstallPlugin: mock().mockResolvedValue(undefined),
    detectMcpStatuses: mock().mockResolvedValue({}),
    connectMcpServer: mock().mockResolvedValue(undefined),
    disconnectMcpServer: mock().mockResolvedValue(undefined),
    ...overrides,
  };
}
