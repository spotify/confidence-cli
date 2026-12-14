import type { Argv } from 'yargs';
import {
  authenticateWithClientCredentials,
  beginLogin,
  CALLBACK_ADDRESS,
  finishLogin,
} from '@spotify-confidence/core';
import { hint, markFailed, message } from '@output/index.js';
import { browserLogin, LOGIN_PROMPT } from '@utils/index.js';

/** Non-interactive login using a Confidence IAM API client's ID and secret. */
async function clientCredentialsLogin(argv: Record<string, unknown>): Promise<void> {
  const clientId = argv.clientId as string | undefined;
  const clientSecret = argv.clientSecret as string | undefined;
  if (!clientId || !clientSecret) {
    markFailed('Provide both --client-id and --client-secret to sign in with an API client.');
    return;
  }
  try {
    const result = await authenticateWithClientCredentials({
      clientId,
      clientSecret,
      profile: argv.profile as string | undefined,
    });
    message(`Authenticated as ${result.workspace ?? 'unknown'} (${result.region})`);
  } catch (err) {
    markFailed(`Login failed: ${(err as Error).message}`);
  }
}

/** For agents and remote shells: one command prints the URL, the next one finishes. */
async function twoStepLogin(argv: Record<string, unknown>): Promise<void> {
  const profile = argv.profile as string | undefined;
  const code = argv.code as string | undefined;
  if (code === undefined) {
    message(`Sign in at:\n${beginLogin({ profile })}`);
    message(
      `The browser then shows a "can't connect" page for ${CALLBACK_ADDRESS}. Copy its full address and run:\n` +
        "  confidence login --code '<address>'",
    );
    return;
  }
  try {
    const result = await finishLogin({ input: code, profile });
    message(`Authenticated as ${result.workspace ?? 'unknown'} (${result.region})`);
  } catch (err) {
    // Agents run this without a terminal, where hint() prints nothing, so the next step is in the error.
    markFailed(
      `Login failed: ${(err as Error).message}\nPaste the address again, or run \`confidence login --no-wait\` to start over.`,
    );
  }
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
      })
      .option('client-id', {
        type: 'string',
        describe: 'Sign in non-interactively with a Confidence API client ID',
      })
      .option('client-secret', {
        type: 'string',
        describe: 'Sign in non-interactively with a Confidence API client secret',
      });
  },
  async handler(argv: Record<string, unknown>) {
    if (argv.clientId !== undefined || argv.clientSecret !== undefined) {
      await clientCredentialsLogin(argv);
      return;
    }
    if (argv.wait === false || argv.code !== undefined) {
      await twoStepLogin(argv);
      return;
    }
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
