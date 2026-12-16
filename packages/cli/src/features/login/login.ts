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
import { error, isJsonOutput, markFailed, message, type FormatFlags } from '@output/index.js';
import { withInterrupt } from '@utils/interrupt.js';

/** `begin` prints a code and exits (`--no-wait`), `finish` completes it, `wait` does both. */
export type LoginStep = 'begin' | 'finish' | 'wait';

export async function deviceLogin(opts: {
  step: LoginStep;
  /** `--finish --no-wait` checks once instead of waiting for approval. */
  wait: boolean;
  profile?: string;
  flags: FormatFlags;
  openBrowser?: boolean;
}): Promise<void> {
  const { step, profile, flags } = opts;
  await withInterrupt(async (signal) => {
    try {
      if (step === 'finish') {
        printAuthResult(await finishDeviceLogin({ profile, wait: opts.wait, signal }), flags);
      } else if (step === 'begin') {
        printPendingLogin(await beginDeviceLogin({ profile, signal }), flags, profile);
      } else {
        const result = await authenticateWithDevice({
          profile,
          openBrowser: opts.openBrowser,
          signal,
          onPrompt: (auth) => printDevicePrompt(auth, isJsonOutput(flags) ? error : message),
        });
        printAuthResult(result, flags);
      }
    } catch (err) {
      if (err instanceof AuthCancelledError) {
        error('Login cancelled.');
        process.exitCode = 130;
        return;
      }
      markFailed(loginFailure(err, profile));
    }
  });
}
