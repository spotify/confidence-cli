import {
  AuthCancelledError,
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
  // Ctrl+C clears the pending code, so a later --finish can't complete a cancelled sign-in.
  const interrupt = new AbortController();
  const onSigint = () => interrupt.abort();
  process.once('SIGINT', onSigint);
  const signal = interrupt.signal;

  try {
    if (argv.finish) {
      printAuthResult(await finishDeviceLogin({ profile, wait, signal }), flags);
    } else if (!wait) {
      printPendingLogin(await beginDeviceLogin({ profile, signal }), flags, profile);
    } else {
      const result = await authenticateWithDevice({
        profile,
        openBrowser: argv.browser as boolean | undefined,
        signal,
        onPrompt: (auth) => printDevicePrompt(auth, isJsonOutput(flags) ? error : message),
      });
      printAuthResult(result, flags);
    }
  } catch (err) {
    if (err instanceof AuthCancelledError || signal.aborted) {
      error('Login cancelled.');
      process.exitCode = 130;
      return;
    }
    markFailed(loginFailure(err, profile));
  } finally {
    process.off('SIGINT', onSigint);
  }
}
