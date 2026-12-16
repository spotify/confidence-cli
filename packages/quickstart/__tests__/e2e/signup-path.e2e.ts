import { buildTestJwt } from '@spotify-confidence/testing/auth';
import {
  createSession,
  navigatePastGoalSelection,
  navigatePastWelcome,
} from '@spotify-confidence/testing/e2e';

describe('signup flow', () => {
  it('signs up, creates a workspace and signs in to it with device codes', async () => {
    // Arrange a default account that the named profile must not reuse.
    using session = createSession({ token: buildTestJwt(), extraArgs: ['--profile', 'work'] });
    await navigatePastWelcome(session);
    await navigatePastGoalSelection(session);
    await session.waitForText('Log in to a Confidence account');

    await session.press('ArrowDown');
    await session.press('Enter');
    await session.waitForText('Create your Confidence account');
    await session.waitForText('Code: TEST-CODE');
    await session.waitForText('Signed up');

    await session.waitForText("You're already in accounts/test");
    await session.press('ArrowDown');
    await session.press('Enter');
    await session.waitForText('Workspace name');
    await session.write('Acme');
    await session.press('Enter');
    await session.waitForText("Your company's website");
    await session.press('Enter');
    await session.waitForText('Where should your data be stored?');
    await session.press('Enter');
    await session.waitForText('Logging in to your new workspace');
    await session.waitForText('Code: TEST-CODE');
    await session.waitForText('Workspace Acme (e2e) is ready');

    await session.waitForText('Select agent to set up');
  });
});
