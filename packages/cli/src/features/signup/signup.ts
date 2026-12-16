import confirm from '@inquirer/confirm';
import {
  authenticateWithDevice,
  COUNTRY_NOT_SUPPORTED,
  createAccount,
  describeAccountFailure,
  EMAIL_NOT_VERIFIED,
  env,
  extractWorkspace,
  fetchUserInfo,
  getTelemetry,
  identifyWithDevice,
  isCountrySupported,
  readCredentials,
  type TelemetryEvent,
} from '@spotify-confidence/core';
import { ENV_VARS } from '@spotify-confidence/shared-kernel';
import { authCommand, printAuthResult, printDevicePrompt, retryLogin } from '@output/auth.js';
import { error, extractFlags, markFailed, warn, type FormatFlags } from '@output/index.js';
import { dryRunGuard } from '@utils/dry-run.js';
import { SignupAborted } from './errors.js';
import {
  collectWorkspaceDetails,
  readWorkspaceFlags,
  validateWorkspaceFlags,
  type WorkspaceFlags,
} from './workspace-details.js';

export async function runSignup(argv: Record<string, unknown>): Promise<void> {
  const profile = argv.profile as string | undefined;
  const interactive = Boolean(process.stdin.isTTY);
  const flags = readWorkspaceFlags(argv);

  if (dryRunGuard(argv, { action: 'signup', profile: profile ?? null, workspace: flags })) return;

  const problems = validateWorkspaceFlags(flags, interactive);
  if (problems.length > 0) {
    getTelemetry().track(signupFailed());
    markFailed(problems.join('\n'));
    return;
  }

  const interrupt = new AbortController();
  const onSigint = () => interrupt.abort();
  process.once('SIGINT', onSigint);

  try {
    await signup({
      profile,
      flags,
      interactive,
      interrupt: interrupt.signal,
      force: Boolean(argv.force),
      format: extractFlags(argv),
    });
  } catch (err) {
    if (err instanceof SignupAborted || interrupt.signal.aborted || isPromptExit(err)) {
      getTelemetry().track(signupAborted());
      error('Sign-up cancelled.');
      if (!(err instanceof SignupAborted)) process.exitCode = 130;
      return;
    }
    getTelemetry().track(signupFailed());
    markFailed(`Sign-up failed: ${(err as Error).message}`);
  } finally {
    process.off('SIGINT', onSigint);
  }
}

async function signup(opts: {
  profile: string | undefined;
  flags: WorkspaceFlags;
  interactive: boolean;
  interrupt: AbortSignal;
  force: boolean;
  format: FormatFlags;
}): Promise<void> {
  const { profile, interactive, interrupt } = opts;
  if (!opts.force) await confirmReplacingCredentials(profile, interactive);

  if (!(await isCountrySupported(interrupt))) throw new Error(COUNTRY_NOT_SUPPORTED);

  const signupAuth = await identifyWithDevice({
    signal: interrupt,
    onPrompt: (auth) =>
      printDevicePrompt(auth, error, 'Create your Confidence login there and confirm the code.'),
  });
  const token = signupAuth.accessToken;
  const email = await waitForVerifiedEmail(token, opts);

  const details = await collectWorkspaceDetails(opts.flags, email);
  error('\nCreating your workspace...');
  const created = await createAccount(token, details, interrupt);
  if (!created.ok) throw new Error(describeAccountFailure(created));
  const { loginId, displayName } = created.account;

  error(`\nSign in to ${displayName} to finish.`);
  const result = await authenticateWithDevice({
    profile,
    signal: interrupt,
    onPrompt: (auth) => printDevicePrompt(auth, error, `Pick ${displayName} and confirm the code.`),
  }).catch((err: unknown) => {
    warn(`Workspace ${loginId} was created. Run \`${retryLogin(err, profile)}\` to log in to it.`);
    throw err;
  });

  getTelemetry().updateRegion(result.region);
  getTelemetry().track(signupCompleted());
  printAuthResult(result, opts.format, created.account);
  if (env(ENV_VARS.token)) {
    warn(
      'CONFIDENCE_TOKEN is set and overrides saved credentials. Unset it to use the saved session.',
    );
  }
}

async function waitForVerifiedEmail(
  token: string,
  {
    interactive,
    interrupt,
    profile,
  }: { interactive: boolean; interrupt: AbortSignal; profile?: string },
): Promise<string | undefined> {
  for (;;) {
    const user = await fetchUserInfo(token, interrupt);
    if (user.emailVerified !== false) return user.email;
    if (!interactive)
      throw new Error(
        `${EMAIL_NOT_VERIFIED} Then run \`${authCommand('signup', profile)}\` again with the same workspace options.`,
      );
    error(EMAIL_NOT_VERIFIED);
    const verified = await confirm(
      { message: 'Have you verified your email?', default: true },
      { output: process.stderr },
    );
    if (!verified) throw new SignupAborted();
  }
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

function signupCompleted(): TelemetryEvent {
  return { step: 'signup.result', action: 'completed', sentiment: 'positive', completion: 'done' };
}

function signupFailed(): TelemetryEvent {
  return { step: 'signup.result', action: 'failed', sentiment: 'frustrated', completion: 'done' };
}

function signupAborted(): TelemetryEvent {
  return { step: 'signup.result', action: 'aborted', completion: 'done' };
}
