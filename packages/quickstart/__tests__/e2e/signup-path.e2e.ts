import {
  createSession,
  navigatePastGoalSelection,
  navigatePastWelcome,
  simulateAuthCallback,
} from '@spotify-confidence/testing/e2e';

describe('signup flow', () => {
  it('creates a new account from the Authenticate screen and continues the wizard', async () => {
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
    await session.waitForText('Account created');

    // InstallPlugins
    await session.waitForText('Select agent to set up');
  });
});
