import confirm from '@inquirer/confirm';
import {
  ALREADY_HAS_ACCOUNT,
  AuthCancelledError,
  createWorkspace,
  EMAIL_NOT_VERIFIED,
  env,
  extractAccountName,
  extractWorkspace,
  fetchUserInfo,
  getTelemetry,
  keepDeviceSession,
  readCredentials,
  SignInAfterCreateFailed,
  signInToWorkspace,
  startSignup,
  type AuthResult,
  type CreatedAccount,
  type TelemetryEvent,
} from '@spotify-confidence/core';
import { ENV_VARS } from '@spotify-confidence/shared-kernel';
import { authCommand, printAuthResult, printDevicePrompt, retryLogin } from '@output/auth.js';
import {
  error,
  extractFlags,
  isJsonOutput,
  markFailed,
  print,
  warn,
  type FormatFlags,
} from '@output/index.js';
import { dryRunGuard } from '@utils/dry-run.js';
import { withInterrupt } from '@utils/interrupt.js';
import { SignupAborted } from './errors.js';
import {
  collectWorkspaceDetails,
  readWorkspaceFlags,
  validateWorkspaceFlags,
  type WorkspaceFlags,
} from './workspace-details.js';

const SIGNUP_COMPLETED: TelemetryEvent = {
  step: 'signup.result',
  action: 'completed',
  sentiment: 'positive',
  completion: 'done',
};
const SIGNUP_FAILED: TelemetryEvent = {
  step: 'signup.result',
  action: 'failed',
  sentiment: 'frustrated',
  completion: 'done',
};
const SIGNUP_ABORTED: TelemetryEvent = {
  step: 'signup.result',
  action: 'aborted',
  completion: 'done',
};

export async function runSignup(argv: Record<string, unknown>): Promise<void> {
  const profile = argv.profile as string | undefined;
  const interactive = Boolean(process.stdin.isTTY);
  const flags = readWorkspaceFlags(argv);
  const format = extractFlags(argv);

  if (dryRunGuard(argv, { action: 'signup', profile: profile ?? null, workspace: flags })) return;

  const problems = validateWorkspaceFlags(flags, interactive);
  if (problems.length > 0) {
    getTelemetry().track(SIGNUP_FAILED);
    markFailed(problems.join('\n'));
    return;
  }

  await withInterrupt(async (signal) => {
    try {
      await signup({
        profile,
        flags,
        interactive,
        signal,
        force: Boolean(argv.force),
        openBrowser: argv.browser as boolean | undefined,
        format,
      });
    } catch (err) {
      if (err instanceof SignInAfterCreateFailed) {
        printUnfinishedSignIn(err, profile, format);
        process.exitCode = signal.aborted ? 130 : 1;
        return;
      }
      if (err instanceof SignupAborted || signal.aborted || isPromptExit(err)) {
        getTelemetry().track(SIGNUP_ABORTED);
        error('Sign-up cancelled.');
        if (!(err instanceof SignupAborted)) process.exitCode = 130;
        return;
      }
      getTelemetry().track(SIGNUP_FAILED);
      markFailed(`Sign-up failed: ${(err as Error).message}`);
    }
  });
}

async function signup(opts: {
  profile: string | undefined;
  flags: WorkspaceFlags;
  interactive: boolean;
  signal: AbortSignal;
  force: boolean;
  openBrowser: boolean | undefined;
  format: FormatFlags;
}): Promise<void> {
  const { profile, interactive } = opts;
  if (!opts.force) await confirmReplacingCredentials(profile, interactive);

  const { signal, openBrowser } = opts;
  const token = await startSignup({
    openBrowser,
    signal,
    onPrompt: (prompt) =>
      printDevicePrompt(prompt, error, 'Create your Confidence login there and confirm the code.'),
  });

  const existing = extractAccountName(token);
  if (existing) {
    if (!(interactive && !isJsonOutput(opts.format) && (await confirmExisting(existing)))) {
      throw new Error(ALREADY_HAS_ACCOUNT);
    }
    return finish(keepDeviceSession(token, profile), opts.format);
  }

  let user = await fetchUserInfo(token, signal);
  while (user.emailVerified === false) {
    await waitForVerifiedEmail(profile, interactive);
    user = await fetchUserInfo(token, signal);
  }
  const details = await collectWorkspaceDetails(opts.flags, user.email);
  error('\nCreating your workspace...');
  const account = await createWorkspace(token, details, signal);
  getTelemetry().track(SIGNUP_COMPLETED);

  error(`\nSign in to ${account.displayName} to finish.`);
  const auth = await signInToWorkspace(account, {
    profile,
    openBrowser,
    signal,
    onPrompt: (prompt) =>
      printDevicePrompt(prompt, error, `Pick ${account.displayName} and confirm the code.`),
  });
  finish(auth, opts.format, account);
}

function finish(auth: AuthResult, format: FormatFlags, account?: CreatedAccount): void {
  getTelemetry().updateRegion(auth.region);
  printAuthResult(auth, format, account);
  if (env(ENV_VARS.token)) {
    warn(
      'CONFIDENCE_TOKEN is set and overrides saved credentials. Unset it to use the saved session.',
    );
  }
}

function confirmExisting(workspace: string): Promise<boolean> {
  return confirm(
    {
      message: `You're already in ${workspace}, and a login can only have one workspace. Sign in to it?`,
      default: true,
    },
    { output: process.stderr },
  );
}

async function waitForVerifiedEmail(profile: string | undefined, interactive: boolean) {
  if (!interactive) {
    throw new Error(
      `${EMAIL_NOT_VERIFIED} Then run \`${authCommand('signup', profile)}\` again with the same workspace options.`,
    );
  }
  error(EMAIL_NOT_VERIFIED);
  const verified = await confirm(
    { message: 'Have you verified your email?', default: true },
    { output: process.stderr },
  );
  if (!verified) throw new SignupAborted();
}

async function confirmReplacingCredentials(
  profile: string | undefined,
  interactive: boolean,
): Promise<void> {
  const existing = readCredentials(profile)?.accessToken;
  if (!existing) return;

  const who = safeWorkspace(existing) ?? 'an existing account';
  if (!interactive) {
    throw new Error(`Already logged in as ${who}. Use --force to replace these credentials.`);
  }
  const confirmed = await confirm(
    {
      message: `Already logged in as ${who}. Create a new account and replace these credentials?`,
      default: false,
    },
    { output: process.stderr },
  );
  if (!confirmed) throw new SignupAborted();
}

function printUnfinishedSignIn(
  err: SignInAfterCreateFailed,
  profile: string | undefined,
  flags: FormatFlags,
): void {
  const { displayName, loginId } = err.account;
  const nextCommand = retryLogin(err.cause, profile);
  if (!(err.cause instanceof AuthCancelledError)) error(`Signing in failed: ${err.message}`);
  warn(
    `Workspace ${displayName} (${loginId}) was created. Run \`${nextCommand}\` to log in to it.`,
  );
  if (isJsonOutput(flags)) {
    print({
      data: { createdWorkspace: { displayName, loginId }, workspace: null, nextCommand },
      flags,
    });
  }
}

function isPromptExit(err: unknown): boolean {
  return err instanceof Error && err.name === 'ExitPromptError';
}

function safeWorkspace(token: string): string | undefined {
  try {
    return extractWorkspace(token);
  } catch {
    return undefined;
  }
}
