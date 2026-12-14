import type { Argv } from 'yargs';
import { authenticateWithClientCredentials } from '@spotify-confidence/core';
import { extractFlags, hint, isJsonOutput, markFailed, message, print } from '@output/index.js';
import { browserLogin } from '@utils/index.js';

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
    const flags = extractFlags(argv);
    if (isJsonOutput(flags)) {
      print({ data: { workspace: result.workspace ?? 'unknown', region: result.region }, flags });
    } else {
      message(`Authenticated as ${result.workspace ?? 'unknown'} (${result.region})`);
    }
  } catch (err) {
    markFailed(`Login failed: ${(err as Error).message}`);
  }
}

export const loginCommand = {
  command: 'login',
  describe: 'Sign in to Confidence via browser OAuth or API client credentials',
  builder(yargs: Argv) {
    return yargs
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
