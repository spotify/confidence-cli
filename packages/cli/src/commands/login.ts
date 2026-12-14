import type { Argv } from 'yargs';
import {
  authenticateWithClientCredentials,
  authenticateWithDevice,
  beginDeviceLogin,
  finishDeviceLogin,
} from '@spotify-confidence/core';
import { extractFlags, isJsonOutput, markFailed, message, print } from '@output/index.js';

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

/** Hosted /device sign-in & inline sign-up (works on any machine, zero localhost callback). */
async function deviceLogin(argv: Record<string, unknown>): Promise<void> {
  const profile = argv.profile as string | undefined;
  const flags = extractFlags(argv);
  const noWait = argv.wait === false;
  const finish = Boolean(argv.finish);

  try {
    if (finish) {
      const result = await finishDeviceLogin({ profile, wait: !noWait });
      if (isJsonOutput(flags)) {
        print({
          data: { workspace: result.workspace ?? 'unknown', region: result.region },
          flags,
        });
      } else {
        message(`Authenticated as ${result.workspace ?? 'unknown'} (${result.region})`);
      }
      return;
    }

    if (noWait) {
      const auth = await beginDeviceLogin({ profile });
      const payload = {
        userCode: auth.userCode,
        verificationUri: auth.verificationUri,
        verificationUriComplete: auth.verificationUriComplete,
        expiresIn: auth.expiresIn,
        nextCommand: 'confidence login --finish',
      };
      if (isJsonOutput(flags)) {
        print({ data: payload, flags });
      } else {
        message(`Open this link on your phone or browser:\n  ${auth.verificationUriComplete}`);
        message(`Code: ${auth.userCode}`);
        message(
          'Sign in or create a workspace there, approve, then run:\n  confidence login --finish',
        );
      }
      return;
    }

    const result = await authenticateWithDevice({
      profile,
      openBrowser: argv.browser as boolean | undefined,
      onPrompt: (auth) => {
        message(`Open this link on your phone or browser:\n  ${auth.verificationUriComplete}`);
        message(`Code: ${auth.userCode}`);
        message('Sign in or create a workspace there, then approve. Waiting for approval...');
      },
    });
    if (isJsonOutput(flags)) {
      print({
        data: { workspace: result.workspace ?? 'unknown', region: result.region },
        flags,
      });
    } else {
      message(`Authenticated as ${result.workspace ?? 'unknown'} (${result.region})`);
    }
  } catch (err) {
    markFailed(`Login failed: ${(err as Error).message}`);
  }
}

export const loginCommand = {
  command: 'login',
  describe: 'Sign in or create a Confidence workspace from any phone or browser',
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
    await deviceLogin(argv);
  },
};
