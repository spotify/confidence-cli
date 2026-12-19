import { describe, it, expect } from 'bun:test';
import { buildExpiredJwt, buildTestJwt } from '@spotify-confidence/testing/auth';
import {
  createSession,
  navigatePastWelcome,
  navigatePastGoalSelection,
  navigatePastAuth,
} from '@spotify-confidence/testing/e2e';

describe('when a session is saved', () => {
  it('continues with it when the user picks it', async () => {
    using session = createSession({ token: buildTestJwt() });

    await navigatePastWelcome(session);
    await navigatePastGoalSelection(session);

    await session.waitForText('Use existing account');
    await session.press('Enter');
    await session.waitForText('Authenticated');

    // Continues to InstallPlugins
    await session.waitForText('Which CLI agent would you like to use?');
  });

  it('asks to log in again when it has expired', async () => {
    using session = createSession({ token: buildExpiredJwt() });

    await navigatePastWelcome(session);
    await navigatePastGoalSelection(session);

    await navigatePastAuth(session);

    // Continues to InstallPlugins
    await session.waitForText('Which CLI agent would you like to use?');
  });
});
