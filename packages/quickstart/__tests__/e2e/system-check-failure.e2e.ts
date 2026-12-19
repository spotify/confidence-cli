import { describe, it, expect } from 'bun:test';
import { createSession, navigateToGoalSelection } from '@spotify-confidence/testing/e2e';

describe('when system check fails', () => {
  it('warns but lets the user continue when git is missing', async () => {
    using session = createSession({ systemCommands: ['node'] });

    await session.waitForText('Start setup');
    await session.press('Enter');

    await session.waitForText('System Check');
    await session.waitForText('Some optional tools are missing');
    await session.waitForText('Git (optional)');
    await session.waitForText('Continue without it');

    await session.press('Enter');
    await session.waitForText('Select the features');
  });

  it('shows error when node is not on PATH', async () => {
    using session = createSession({ systemCommands: ['git'] });

    await session.waitForText('Start setup');
    await session.press('Enter');

    await session.waitForText('System Check');
    await session.waitForText('Some required tools are missing');
    expect(session.snapshot()).toMatchSnapshot('system-check-node-missing');
  });

  it('exits with code 1 when user selects Quit', async () => {
    using session = createSession({ systemCommands: ['node'] });

    await session.waitForText('Start setup');
    await session.press('Enter');

    await session.waitForText('Continue without it');
    await session.pressRepeat('ArrowDown', 2);
    await session.press('Enter');

    const exitCode = await session.waitForExit();
    expect(exitCode).toBe(1);
  });
});

it('continues without Node.js for a detected Python project', async () => {
  using session = createSession({ project: 'python-statsig', systemCommands: ['git'] });
  await navigateToGoalSelection(session);
});
