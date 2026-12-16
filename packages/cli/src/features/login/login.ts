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
import { loginCommand, loginFailure, printDevicePrompt } from '@utils/auth.js';

function printAuthResult(result: AuthResult, flags: FormatFlags): void {
  const workspace = result.workspace ?? 'unknown';
  if (isJsonOutput(flags)) {
    print({
      data: { workspace, region: result.region },
      flags,
    });
  } else {
    message(`Authenticated as ${workspace} (${result.region})`);
  }
}

export async function deviceLogin(
  argv: Record<string, unknown>,
): Promise<'completed' | 'pending' | 'failed'> {
  const profile = argv.profile as string | undefined;
  const flags = extractFlags(argv);
  const noWait = argv.wait === false;
  const finish = Boolean(argv.finish);

  try {
    if (finish) {
      printAuthResult(await finishDeviceLogin({ profile, wait: !noWait }), flags);
      return 'completed';
    }

    if (noWait) {
      const auth = await beginDeviceLogin({ profile });
      const nextCommand = loginCommand(profile, true);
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
        printDevicePrompt(
          auth,
          message,
          `Sign in there and confirm the code, then run:\n  ${nextCommand}`,
        );
      }
      return 'pending';
    }

    const result = await authenticateWithDevice({
      profile,
      openBrowser: argv.browser as boolean | undefined,
      onPrompt: (auth) => printDevicePrompt(auth, isJsonOutput(flags) ? error : message),
    });
    printAuthResult(result, flags);
    return 'completed';
  } catch (err) {
    markFailed(loginFailure(err, profile));
    return 'failed';
  }
}
