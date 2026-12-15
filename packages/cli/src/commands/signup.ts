import type { Argv } from 'yargs';
import { runSignup } from '@features/signup/index.js';
import { markFailed } from '@output/index.js';
import { dryRunGuard } from '@utils/dry-run.js';
import { safely } from '@utils/index.js';
import { deviceLogin, withDeviceOptions } from './login.js';

const retiredOptions = ['display-name', 'region', 'admin-email'];

export const signupCommand = {
  command: 'signup',
  describe: 'Create a Confidence workspace in your browser and sign in',
  builder(yargs: Argv) {
    const builder = withDeviceOptions(yargs).option('force', {
      type: 'boolean',
      default: false,
      describe: 'Replace existing credentials without asking',
    });
    // Recognize old scripts only to explain how to migrate them.
    for (const option of retiredOptions) {
      builder.option(option, { type: 'string', hidden: true });
    }
    return builder;
  },
  handler: safely(async (argv) => {
    const retired = retiredOptions.filter((option) => argv[option] !== undefined);
    if (retired.length) {
      markFailed(
        `Remove --${retired.join(', --')} and run \`confidence signup\` again. You now create your workspace in the browser.`,
      );
      return;
    }
    if (dryRunGuard(argv, { action: 'signup', mode: 'device', profile: argv.profile ?? null })) {
      return;
    }
    await runSignup(argv, deviceLogin);
  }),
};
