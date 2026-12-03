import { hint, markFailed, message } from '@output/index.js';
import { browserLogin } from '@utils/index.js';

export const loginCommand = {
  command: 'login',
  describe: 'Sign in to Confidence via browser OAuth',
  async handler(argv: Record<string, unknown>) {
    try {
      await browserLogin({
        profile: argv.profile as string | undefined,
        prompt: 'Opening browser for authentication...',
        say: message,
      });
    } catch (err) {
      markFailed(`Login failed: ${(err as Error).message}`);
      hint('No account yet? Run `confidence signup` to create one.');
    }
  },
};
