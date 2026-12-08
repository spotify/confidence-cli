import { dirname } from 'node:path';
import { isWindows } from '@spotify-confidence/shared-kernel';
import { createSession } from '@spotify-confidence/testing/e2e';

describe('when system check fails', () => {
  it('warns but lets the user continue when git is missing', async () => {
    // PATH with node but no git
    using session = createSession({ systemPath: dirname(process.execPath) });

    // Welcome
    await session.waitForText('Start setup');
    await session.press('Enter');

    // SystemCheck — git is optional
    await session.waitForText('System Check');
    await session.waitForText('Some optional tools are missing');
    await session.waitForText('Git (optional)');
    await session.waitForText('Continue without it');

    await session.press('Enter');
    await session.waitForText('Select the features');
  });

  /**
   * @todo Make this test work on Windows. It currently relies on `/usr/bin`
   * as a PATH that contains git but not node, which has no direct Windows
   * equivalent. Constructing one portably is non-trivial because git's
   * install location varies across Windows setups.
   */
  it.skipIf(isWindows)('shows error when node is not on PATH', async () => {
    using session = createSession({ systemPath: '/usr/bin' });

    await session.waitForText('Start setup');
    await session.press('Enter');

    // SystemCheck — node not found on PATH
    await session.waitForText('System Check');
    await session.waitForText('Some required tools are missing');
    expect(session.snapshot()).toMatchSnapshot('system-check-node-missing');
  });

  it('exits with code 1 when user selects Quit', async () => {
    using session = createSession({ systemPath: dirname(process.execPath) });

    await session.waitForText('Start setup');
    await session.press('Enter');

    // SystemCheck — select Quit (3rd option: Continue, Retry, Quit)
    await session.waitForText('Optional tools are missing');
    await session.press('ArrowDown');
    await session.press('ArrowDown');
    await session.press('Enter');

    const exitCode = await session.waitForExit();
    expect(exitCode).toBe(1);
  });
});
