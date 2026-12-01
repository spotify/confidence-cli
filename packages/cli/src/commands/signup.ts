import type { Argv } from 'yargs';
import { runSignup } from '@features/signup/index.js';
import { safely } from '@utils/index.js';

export const signupCommand = {
  command: 'signup',
  describe: 'Create a new Confidence account via browser',
  builder(yargs: Argv) {
    return yargs.option('force', {
      type: 'boolean',
      default: false,
      describe: 'Replace existing credentials without asking',
    });
  },
  handler: safely(runSignup),
};
