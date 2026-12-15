import {
  createSession,
  navigatePastGoalSelection,
  navigatePastWelcome,
} from '@spotify-confidence/testing/e2e';

describe('signup flow', () => {
  it('continues directly to agent setup after hosted signup', async () => {
    using session = createSession();
    await navigatePastWelcome(session);
    await navigatePastGoalSelection(session);

    // Authenticate — choose sign-up
    await session.waitForText('Create a new Confidence account');
    await session.press('ArrowDown');
    await session.press('Enter');
    await session.waitForText('Create your Confidence account');
    await session.waitForText('Waiting for browser sign-up');

    await session.waitForText('https://example.test/activate?user_code=TEST-CODE');
    await session.waitForText('Code: TEST-CODE');
    await session.waitForText('Authenticated');

    // InstallPlugins
    await session.waitForText('Select agent to set up');
  });
});
