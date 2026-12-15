import confirm from '@inquirer/confirm';
import { env, extractWorkspace, getTelemetry, readCredentials } from '@spotify-confidence/core';
import { ENV_VARS, SIGNUP_URL } from '@spotify-confidence/shared-kernel';
import { error, extractFlags, isJsonOutput, markFailed, message, warn } from '@output/index.js';

export async function runSignup(
  argv: Record<string, unknown>,
  deviceLogin: (argv: Record<string, unknown>) => Promise<'completed' | 'pending' | 'failed'>,
): Promise<void> {
  const profile = argv.profile as string | undefined;
  if (!argv.force && !(await confirmReplacingCredentials(profile))) return;

  if (!argv.finish) {
    const say = isJsonOutput(extractFlags(argv)) ? error : message;
    say(`Create your workspace at ${SIGNUP_URL}, then sign in below with the same account.`);
  }
  const outcome = await deviceLogin(argv);
  if (outcome === 'failed') {
    getTelemetry().track({
      step: 'signup.result',
      action: 'failed',
      sentiment: 'frustrated',
      completion: 'done',
    });
    return;
  }
  if (outcome === 'pending') return;

  getTelemetry().track({
    step: 'signup.result',
    action: 'completed',
    sentiment: 'positive',
    completion: 'done',
  });
  if (env(ENV_VARS.token)) {
    warn(
      'CONFIDENCE_TOKEN is set and overrides saved credentials. Unset it to use the new account.',
    );
  }
}

async function confirmReplacingCredentials(profile: string | undefined): Promise<boolean> {
  const existing = readCredentials(profile)?.accessToken;
  if (!existing) return true;

  const who = safeWorkspace(existing) ?? 'an existing account';
  if (!process.stdin.isTTY) {
    markFailed(`Already logged in as ${who}. Use --force to replace these credentials.`);
    return false;
  }
  try {
    const confirmed = await confirm({
      message: `Already logged in as ${who}. Create a new account and replace these credentials?`,
      default: false,
    });
    if (confirmed) return true;
  } catch (err) {
    if (!(err instanceof Error && err.name === 'ExitPromptError')) throw err;
    process.exitCode = 130;
  }
  getTelemetry().track({ step: 'signup.result', action: 'aborted', completion: 'done' });
  message('Sign-up cancelled.');
  return false;
}

function safeWorkspace(token: string): string | undefined {
  try {
    return extractWorkspace(token);
  } catch {
    return undefined;
  }
}
