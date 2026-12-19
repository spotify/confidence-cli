import type { Argv } from 'yargs';
import { deviceLogin, type LoginStep } from '#features/login/index.js';
import { extractFlags } from '#output/index.js';
import { dryRunGuard } from '#utils/dry-run.js';

export const loginCommand = {
  command: 'login',
  describe: 'Sign in to Confidence from any phone or browser',
  builder(yargs: Argv) {
    return yargs
      .option('browser', {
        type: 'boolean',
        describe:
          'Open the verification link in a local browser (use --no-browser over SSH or in a container)',
      })
      .option('wait', {
        type: 'boolean',
        default: true,
        describe:
          'Wait for approval. --no-wait prints the verification link and exits; finish with --finish (for agents)',
      })
      .option('finish', {
        type: 'boolean',
        default: false,
        describe: 'Finish a --no-wait sign-in after approving in the browser',
      });
  },
  async handler(argv: Record<string, unknown>) {
    const step: LoginStep = argv.finish ? 'finish' : argv.wait === false ? 'begin' : 'wait';
    const profile = argv.profile as string | undefined;
    if (dryRunGuard(argv, { action: 'login', mode: 'device', step, profile: profile ?? null }))
      return;
    await deviceLogin({
      step,
      wait: argv.wait !== false,
      profile,
      flags: extractFlags(argv),
      openBrowser: argv.browser as boolean | undefined,
    });
  },
};
