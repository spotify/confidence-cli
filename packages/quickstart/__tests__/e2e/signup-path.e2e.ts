import { describe, it } from 'bun:test';
import {
  createSession,
  navigatePastGoalSelection,
  navigatePastWelcome,
  simulateAuthCallback,
} from '@spotify-confidence/testing/e2e';

describe('signup flow', () => {
  it('signs up, creates a workspace, and continues the wizard', async () => {
    using session = createSession();
    await navigatePastWelcome(session);
    await navigatePastGoalSelection(session);

    // Authenticate — choose sign-up
    await session.waitForText('Create a new Confidence account');
    await session.press('ArrowDown');
    await session.press('Enter');
    await session.waitForText('Create your Confidence account');
    await session.waitForText('Waiting for browser sign-up');

    await simulateAuthCallback();
    await session.waitForText('Signed up');

    // CreateWorkspace — name and region
    await session.waitForText('Workspace name');
    await session.write('Acme');
    await session.press('Enter');
    await session.waitForText('Where should your data be stored?');
    await session.press('Enter');
    await session.waitForText('Logging in to your new workspace');
    await simulateAuthCallback();
    await session.waitForText('Workspace Acme (e2e) is ready');

    // InstallPlugins
    await session.waitForText('Select agent to set up');
  });
});
