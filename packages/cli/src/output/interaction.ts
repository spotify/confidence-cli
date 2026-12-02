import confirm from '@inquirer/confirm';
import ora from 'ora';
import { isInteractive } from '@spotify-confidence/core';
import { markFailed, message } from './print.js';

/** Resolves true when the action may proceed: --force, or the user confirmed. */
export async function confirmOrForce(
  argv: Record<string, unknown>,
  prompt: string,
): Promise<boolean> {
  if (argv.force) return true;

  if (!isInteractive()) {
    markFailed('Cannot prompt for confirmation without a TTY. Use --force to skip.');
    return false;
  }

  const confirmed = await confirm({ message: prompt, default: false });
  if (!confirmed) message('Aborted.');
  return confirmed;
}

/**
 * Runs `fn` behind a spinner. With `succeed`, the spinner ends with a success or
 * failure mark; otherwise it is cleared so the caller can print the result.
 */
export async function withSpinner<T>(
  text: string,
  fn: () => Promise<T>,
  opts?: { succeed?: string },
): Promise<T> {
  const spinner = ora(text).start();
  try {
    const result = await fn();
    if (opts?.succeed) spinner.succeed(opts.succeed);
    else spinner.stop();
    return result;
  } catch (err) {
    if (opts?.succeed) spinner.fail();
    else spinner.stop();
    throw err;
  }
}
