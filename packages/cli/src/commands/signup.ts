import type { Argv } from 'yargs';
import { REGIONS } from '@spotify-confidence/shared-kernel';
import { LOGIN_METHODS, runSignup } from '@features/signup/index.js';
import { safely } from '@utils/index.js';

export const signupCommand = {
  command: 'signup',
  describe: 'Create a new Confidence account and workspace',
  builder(yargs: Argv) {
    return yargs
      .option('workspace', {
        type: 'string',
        describe: 'Workspace name: unique, used in URLs and to log in',
      })
      .option('display-name', { type: 'string', describe: 'Workspace display name' })
      .option('region', {
        type: 'string',
        choices: REGIONS,
        describe: 'Where data is stored; cannot be changed later',
      })
      .option('login-method', {
        type: 'string',
        choices: LOGIN_METHODS,
        describe: 'How people log in to the workspace',
      })
      .option('admin-email', {
        type: 'string',
        describe: 'First admin (work email); defaults to the sign-up email',
      })
      .option('allowed-domains', {
        type: 'array',
        string: true,
        describe: 'Only allow logins from these email domains',
      })
      .option('force', {
        type: 'boolean',
        default: false,
        describe: 'Replace existing credentials without asking',
      });
  },
  handler: safely(runSignup),
};
