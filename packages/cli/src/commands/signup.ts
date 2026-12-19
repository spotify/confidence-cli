import type { Argv } from 'yargs';
import { REGIONS } from '@spotify-confidence/shared-kernel';
import { runSignup } from '#features/signup/index.js';
import { safely } from '#utils/index.js';

export const signupCommand = {
  command: 'signup',
  describe: 'Create a new Confidence account and workspace',
  builder(yargs: Argv) {
    return yargs
      .option('display-name', {
        type: 'string',
        describe: 'Workspace name, usually your company name',
      })
      .option('region', {
        type: 'string',
        choices: REGIONS,
        describe: "Where data is stored; can't be changed later",
      })
      .option('admin-email', {
        type: 'string',
        describe: 'First admin (work email); defaults to the sign-up email',
      })
      .option('website', {
        type: 'string',
        describe: "Your company's website; defaults to your work email's domain",
      })
      .option('browser', {
        type: 'boolean',
        describe: 'Open the sign-in links in a local browser (use --no-browser over SSH)',
      })
      .option('force', {
        type: 'boolean',
        default: false,
        describe: 'Replace existing credentials without asking',
      });
  },
  handler: safely(runSignup),
};
