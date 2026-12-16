import { SIGNUP_URL } from '@spotify-confidence/shared-kernel';
import { buildTestJwt } from '@spotify-confidence/testing/auth';
import {
  createSession,
  navigatePastGoalSelection,
  navigatePastWelcome,
} from '@spotify-confidence/testing/e2e';

describe('signup flow', () => {
  it('guides a new profile through workspace creation before device approval', async () => {
    // Arrange a default account that the named profile must not reuse.
    using session = createSession({ token: buildTestJwt(), extraArgs: ['--profile', 'work'] });
    await navigatePastWelcome(session);
    await navigatePastGoalSelection(session);
    await session.waitForText('Log in to a Confidence account');

    await session.press('ArrowDown');
    session.checkpoint();
    await session.press('Enter');

    await session.waitForText(SIGNUP_URL);
    await session.waitForText('https://auth.confidence.dev/activate?user_code=TEST-CODE');
    await session.waitForText('Code: TEST-CODE');
    await session.waitForText('Authenticated as accounts/test');
    await session.waitForText('Which CLI agent would you like to use?');
  });
});
