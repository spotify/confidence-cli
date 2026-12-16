import {
  authenticateWithDevice,
  beginDeviceLogin,
  finishDeviceLogin,
} from '@spotify-confidence/core';
import {
  loginFailure,
  printAuthResult,
  printDevicePrompt,
  printPendingLogin,
} from '@output/auth.js';
import { error, extractFlags, isJsonOutput, markFailed, message } from '@output/index.js';

export async function deviceLogin(argv: Record<string, unknown>): Promise<void> {
  const profile = argv.profile as string | undefined;
  const flags = extractFlags(argv);
  const wait = argv.wait !== false;

  try {
    if (argv.finish) {
      printAuthResult(await finishDeviceLogin({ profile, wait }), flags);
    } else if (!wait) {
      printPendingLogin(await beginDeviceLogin({ profile }), flags, profile);
    } else {
      const result = await authenticateWithDevice({
        profile,
        openBrowser: argv.browser as boolean | undefined,
        onPrompt: (auth) => printDevicePrompt(auth, isJsonOutput(flags) ? error : message),
      });
      printAuthResult(result, flags);
    }
  } catch (err) {
    markFailed(loginFailure(err, profile));
  }
}
