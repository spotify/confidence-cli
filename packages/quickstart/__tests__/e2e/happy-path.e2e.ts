import { describe, it, expect } from 'bun:test';
import { createSession, simulateAuthCallback } from '@spotify-confidence/testing/e2e';

describe('happy-path flow', () => {
  it('navigates Welcome → SystemCheck → SelectGoal → Authenticate → InstallPlugins → ConnectTools → OnboardProject → Done', async () => {
    using session = createSession();

    // Welcome
    await session.waitForText('Confidence Quickstart');
    await session.waitForText('Start setup');
    await session.waitForText('React');
    expect(session.snapshot()).toMatchSnapshot('welcome');
    session.checkpoint();
    await session.press('Enter');

    // SystemCheck
    await session.waitForText('System Check');
    await session.waitForText('All checks passed');
    expect(session.snapshot()).toMatchSnapshot('system-check');
    session.checkpoint();

    // SelectGoal
    await session.waitForText("Select the features you'd like to set up");
    expect(session.snapshot()).toMatchSnapshot('select-goal');
    session.checkpoint();
    await session.press('Space');
    await session.press('Enter');

    // Authenticate
    await session.waitForText('Log in to Confidence');
    await session.waitForText('Log in to a Confidence account');
    await session.press('Enter');
    await session.waitForText('Waiting for browser');
    await simulateAuthCallback();
    await session.waitForText('Authenticated');
    expect(session.snapshot()).toMatchSnapshot('authenticate');
    session.checkpoint();

    // InstallPlugins
    await session.waitForText('Select agent to set up');
    await session.waitForText('Which CLI agent would you like to use?');
    expect(session.snapshot()).toMatchSnapshot('install-plugins');
    session.checkpoint();
    await session.press('Enter');

    // ConnectTools
    await session.waitForText('Teach your AI Confidence');
    await session.waitForText('Connect Confidence tools?');
    expect(session.snapshot()).toMatchSnapshot('connect-tools');
    session.checkpoint();
    await session.press('Enter');
    await session.waitForText('Connected successfully');

    // OnboardProject
    await session.waitForText('Start onboarding?');
    expect(session.snapshot()).toMatchSnapshot('onboard-project');
    session.checkpoint();
    await session.press('Enter');
    await session.waitForText('Installing @spotify-confidence/sdk');
    await session.waitForText('onboarding complete', { timeout: 30_000 });

    // Done
    await session.waitForText('Confidence is ready');
    await session.waitForText("What's next?");
    expect(session.snapshot()).toMatchSnapshot('done');
    await session.press('ArrowDown');
    await session.press('Enter');

    const exitCode = await session.waitForExit();
    expect(exitCode).toBe(0);
  });
});
