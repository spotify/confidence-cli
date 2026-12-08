import type { Argv } from 'yargs';
import { beginLogin, finishLogin } from '@spotify-confidence/core';
import { hint, markFailed, message } from '@output/index.js';
import { browserLogin, LOGIN_PROMPT } from '@utils/index.js';

/** For agents and remote shells: one command prints the URL, the next one finishes. */
async function twoStepLogin(argv: Record<string, unknown>): Promise<void> {
  const profile = argv.profile as string | undefined;
  const code = argv.code as string | undefined;
  if (code === undefined) {
    message(`Sign in at:\n${beginLogin({ profile })}`);
    message(
      'The browser then shows a "can\'t connect" page for localhost:8084/callback. Copy its full address and run:\n' +
        "  confidence login --code '<address>'",
    );
    return;
  }
  const result = await finishLogin({ input: code, profile });
  message(`Authenticated as ${result.workspace ?? 'unknown'} (${result.region})`);
}

export const loginCommand = {
  command: 'login',
  describe: 'Sign in to Confidence via browser OAuth',
  builder(yargs: Argv) {
    return yargs
      .option('browser', {
        type: 'boolean',
        describe:
          'Open a browser to sign in. Use --no-browser over SSH or in a container, then paste the callback address',
      })
      .option('wait', {
        type: 'boolean',
        default: true,
        describe:
          'Wait for the sign-in to finish. --no-wait prints the sign-in URL and exits; finish with --code (for agents and unstable SSH)',
      })
      .option('code', {
        type: 'string',
        describe: 'Finish a --no-wait sign-in with the callback address (or code) from the browser',
      });
  },
  async handler(argv: Record<string, unknown>) {
    try {
      if (argv.wait === false || argv.code !== undefined) {
        await twoStepLogin(argv);
        return;
      }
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
