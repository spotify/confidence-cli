import type { Argv } from 'yargs';
import {
  authenticateWithDevice,
  beginDeviceLogin,
  finishDeviceLogin,
  type AuthResult,
} from '@spotify-confidence/core';
import {
  error,
  extractFlags,
  isJsonOutput,
  markFailed,
  message,
  print,
  type FormatFlags,
} from '@output/index.js';
import { dryRunGuard } from '@utils/dry-run.js';

function printAuthResult(result: AuthResult, flags: FormatFlags): void {
  if (isJsonOutput(flags)) {
    print({
      data: { workspace: result.workspace ?? 'unknown', region: result.region },
      flags,
    });
  } else {
    message(`Authenticated as ${result.workspace ?? 'unknown'} (${result.region})`);
  }
}

export async function deviceLogin(
  argv: Record<string, unknown>,
): Promise<'completed' | 'pending' | 'failed'> {
  const profile = argv.profile as string | undefined;
  const flags = extractFlags(argv);
  const noWait = argv.wait === false;
  const finish = Boolean(argv.finish);
  const workspace = argv.workspace as string | undefined;

  try {
    if (finish) {
      printAuthResult(await finishDeviceLogin({ profile, wait: !noWait }), flags);
      return 'completed';
    }

    if (noWait) {
      const auth = await beginDeviceLogin({ profile, workspace });
      const nextCommand = `confidence login --finish${profile ? ` --profile=${profile}` : ''}`;
      const payload = {
        userCode: auth.userCode,
        verificationUri: auth.verificationUri,
        verificationUriComplete: auth.verificationUriComplete,
        expiresIn: auth.expiresIn,
        nextCommand,
      };
      if (isJsonOutput(flags)) {
        print({ data: payload, flags });
      } else {
        message(`Open this link on your phone or browser:\n  ${auth.verificationUriComplete}`);
        message(`Code: ${auth.userCode}`);
        message(`Sign in there and confirm the code, then run:\n  ${nextCommand}`);
      }
      return 'pending';
    }

    const result = await authenticateWithDevice({
      profile,
      workspace,
      openBrowser: argv.browser as boolean | undefined,
      onPrompt: (auth) => {
        const prompt = isJsonOutput(flags) ? error : message;
        prompt(`Open this link on your phone or browser:\n  ${auth.verificationUriComplete}`);
        prompt(`Code: ${auth.userCode}`);
        prompt('Sign in there and confirm the code. Waiting for approval...');
      },
    });
    printAuthResult(result, flags);
    return 'completed';
  } catch (err) {
    markFailed(`Login failed: ${(err as Error).message}`);
    return 'failed';
  }
}

export function withDeviceOptions(yargs: Argv) {
  return yargs
    .option('workspace', {
      type: 'string',
      describe:
        "The workspace to sign in to if you continue with your personal account in the browser's workspace picker",
    })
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
    });
}

export const loginCommand = {
  command: 'login',
  describe: 'Sign in to Confidence from any phone or browser',
  builder: withDeviceOptions,
  async handler(argv: Record<string, unknown>) {
    if (dryRunGuard(argv, { command: 'login', mode: 'device' })) return;
    await deviceLogin(argv);
  },
};
