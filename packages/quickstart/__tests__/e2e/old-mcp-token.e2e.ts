import {
  createSession,
  navigatePastWelcome,
  navigatePastGoalSelection,
  navigatePastAuth,
} from '@spotify-confidence/testing/e2e';
import { createProjectDir, writeClaudeGlobalConfig } from '@spotify-confidence/testing/scaffold';

describe('when an older CLI installed the MCP servers with a fixed token', () => {
  it('replaces them without asking and continues', async () => {
    // Arrange
    using home = createProjectDir('empty');
    using session = createSession({ env: { HOME: home.path } });
    writeClaudeGlobalConfig(home.path, session.cwd, {
      'confidence-flags': {
        type: 'http',
        url: 'https://mcp.confidence.dev/mcp/flags',
        headers: { Authorization: 'Bearer old-token' },
      },
      'confidence-docs': {
        type: 'http',
        url: 'https://mcp.confidence.dev/mcp/docs',
        headers: { Authorization: 'Bearer old-token' },
      },
    });

    // Act
    await navigatePastWelcome(session);
    await navigatePastGoalSelection(session);
    await navigatePastAuth(session);
    await session.waitForText('Which CLI agent would you like to use?');
    await session.press('Enter');

    // Assert
    await session.waitForText('Installed.');
    await session.waitForText('Start onboarding?');
  });
});
