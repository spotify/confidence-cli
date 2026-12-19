import { describe, it, expect } from 'bun:test';
import { buildExpiredJwt, buildTestJwt } from '@spotify-confidence/testing/auth';
import {
  createSession,
  navigatePastWelcome,
  navigatePastGoalSelection,
  navigatePastAuth,
} from '@spotify-confidence/testing/e2e';

describe('when auth token is stale', () => {
  it('prompts user to sign in again instead of using the expired token', async () => {
    using session = createSession({ token: buildExpiredJwt() });

    await navigatePastWelcome(session);
    await navigatePastGoalSelection(session);

    // Authenticate — expired token should be rejected, showing choose-action
    await session.waitForText('Log in to a Confidence account');
    expect(session.snapshot()).toMatchSnapshot('auth-expired');
  });

  it('shows "Use existing account" when the token is still valid', async () => {
    using session = createSession({ token: buildTestJwt() });

    await navigatePastWelcome(session);
    await navigatePastGoalSelection(session);

    // Authenticate — valid token found
    await session.waitForText('Use existing account');
    expect(session.snapshot()).toMatchSnapshot('auth-existing');
  });

  it('uses a valid access token without a refresh token', async () => {
    using session = createSession({ token: buildTestJwt(), refreshToken: null });

    await navigatePastWelcome(session);
    await navigatePastGoalSelection(session);

    await session.waitForText('Use existing account');
    await session.press('Enter');
    await session.waitForText('Authenticated');

    // Continues to InstallPlugins
    await session.waitForText('Which CLI agent would you like to use?');
  });

  it('allows re-authentication after expired token and proceeds normally', async () => {
    using session = createSession({ token: buildExpiredJwt() });

    await navigatePastWelcome(session);
    await navigatePastGoalSelection(session);

    await navigatePastAuth(session);

    // Continues to InstallPlugins
    await session.waitForText('Which CLI agent would you like to use?');
    expect(session.snapshot()).toMatchSnapshot('auth-re-authenticated');
  });

  it('treats a near-expiry token as valid', async () => {
    // Leave room for process startup and navigation on slow CI workers.
    const nearExpiryJwt = buildTestJwt({ exp: Math.floor(Date.now() / 1000) + 60 });
    using session = createSession({ token: nearExpiryJwt });

    await navigatePastWelcome(session);
    await navigatePastGoalSelection(session);

    await session.waitForText('Use existing account');
    expect(session.snapshot()).toMatchSnapshot('auth-near-expiry');
  });

  it('treats a malformed token as invalid and prompts sign-in', async () => {
    using session = createSession({ token: 'not.a.valid.jwt' });

    await navigatePastWelcome(session);
    await navigatePastGoalSelection(session);

    // Malformed JWT cannot be decoded — treated as invalid
    await session.waitForText('Log in to a Confidence account');
    expect(session.snapshot()).toMatchSnapshot('auth-malformed');
  });
});
