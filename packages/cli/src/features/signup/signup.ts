import confirm from '@inquirer/confirm';
import {
  AUTH_TIMEOUT_MS,
  authenticate,
  env,
  extractWorkspace,
  getTelemetry,
  readCredentials,
  type TelemetryEvent,
} from '@spotify-confidence/core';
import { markFailed, message, warn } from '@output/index.js';
import { dryRunGuard } from '@utils/dry-run.js';

export async function runSignup(argv: Record<string, unknown>): Promise<void> {
  const profile = argv.profile as string | undefined;

  if (dryRunGuard(argv, { action: 'signup', profile: profile ?? null })) return;

  const existing = readCredentials(profile)?.accessToken;
  if (existing && !argv.force) {
    const who = safeWorkspace(existing) ?? 'an existing account';
    if (!process.stdin.isTTY) {
      getTelemetry().track(signupFailed());
      markFailed(`Already signed in as ${who}. Use --force to replace these credentials.`);
      return;
    }

    const confirmed = await confirm({
      message: `Already signed in as ${who}. Create a new account and replace these credentials?`,
      default: false,
    });

    if (!confirmed) {
      getTelemetry().track(signupAborted());
      message('Aborted.');
      return;
    }
  }

  const interrupt = new AbortController();
  const onSigint = () => interrupt.abort();
  process.once('SIGINT', onSigint);

  try {
    message('Opening browser to create your Confidence account...');
    const result = await authenticate({
      mode: 'signup',
      profile,
      signal: AbortSignal.any([interrupt.signal, AbortSignal.timeout(AUTH_TIMEOUT_MS)]),
      onUrl: (url) => message(`If the browser did not open, visit:\n${url}`),
    });
    getTelemetry().updateRegion(result.region);
    getTelemetry().track(signupCompleted());
    message(`Account created. Signed in as ${result.workspace ?? 'unknown'} (${result.region})`);
    if (env('CONFIDENCE_TOKEN')) {
      warn(
        'CONFIDENCE_TOKEN is set and overrides saved credentials. Unset it to use the new account.',
      );
    }
  } catch (err) {
    if (interrupt.signal.aborted) {
      getTelemetry().track(signupAborted());
      message('Sign-up cancelled.');
      process.exitCode = 130;
      return;
    }
    getTelemetry().track(signupFailed());
    const msg = err instanceof Error ? err.message : 'Sign-up failed';
    markFailed(`Sign-up failed: ${msg}`);
  } finally {
    process.off('SIGINT', onSigint);
  }
}

function safeWorkspace(token: string): string | undefined {
  try {
    return extractWorkspace(token);
  } catch {
    return undefined;
  }
}

function signupCompleted(): TelemetryEvent {
  return { step: 'signup.result', action: 'completed', sentiment: 'positive', completion: 'done' };
}

function signupFailed(): TelemetryEvent {
  return { step: 'signup.result', action: 'failed', sentiment: 'frustrated', completion: 'done' };
}

function signupAborted(): TelemetryEvent {
  return { step: 'signup.result', action: 'aborted', completion: 'done' };
}
