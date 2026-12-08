import type { Argv } from 'yargs';
import { hint, markFailed, message } from '@output/index.js';
import { browserLogin, LOGIN_PROMPT } from '@utils/index.js';

export const loginCommand = {
  command: 'login',
  describe: 'Sign in to Confidence via browser OAuth',
  builder(yargs: Argv) {
    return yargs.option('browser', {
      type: 'boolean',
      describe:
        'Open a browser to sign in. Use --no-browser over SSH or in a container, then paste the callback address',
    });
  },
  async handler(argv: Record<string, unknown>) {
    try {
      await browserLogin({
        profile: argv.profile as string | undefined,
        prompt: LOGIN_PROMPT,
        say: message,
        browser: argv.browser as boolean | undefined,
        paste: true,
      });
    } catch (err) {
      markFailed(`Login failed: ${(err as Error).message}`);
      hint('No account yet? Run `confidence signup` to create one.');
    }
  },
};
