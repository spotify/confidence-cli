import confirm from '@inquirer/confirm';
import {
  AUTH_TIMEOUT_MS,
  authenticate,
  CONFIDENCE_SITE_URL,
  COUNTRY_NOT_SUPPORTED,
  createAccount,
  describeAccountFailure,
  EMAIL_NOT_VERIFIED,
  env,
  extractWorkspace,
  fetchUserInfo,
  getTelemetry,
  isCountrySupported,
  readCredentials,
  type TelemetryEvent,
  type UserInfo,
} from '@spotify-confidence/core';
import { ENV_VARS } from '@spotify-confidence/shared-kernel';
import { markFailed, message, warn } from '@output/index.js';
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
    });
  } catch (err) {
    if (err instanceof SignupAborted || interrupt.signal.aborted || isPromptExit(err)) {
      getTelemetry().track(signupAborted());
      message('Sign-up cancelled.');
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
}): Promise<void> {
  const { profile, interactive, interrupt } = opts;
  if (!opts.force) await confirmReplacingCredentials(profile, interactive);

  if (!(await isCountrySupported(interrupt))) throw new Error(COUNTRY_NOT_SUPPORTED);

  message('Opening browser to create your Confidence login...');
  const signupAuth = await authenticate({
    mode: 'signup',
    signal: browserSignal(interrupt),
    onUrl: (url) => message(`If the browser did not open, visit:\n${url}`),
  });
  const token = signupAuth.accessToken;
  const user = await waitForVerifiedEmail(token, interactive, interrupt);

  const details = await collectWorkspaceDetails(opts.flags);
  message('\nCreating your workspace...');
  const created = await createAccount(token, details, interrupt);
  if (!created.ok) throw new Error(describeAccountFailure(created));
  const { loginId, displayName } = created.account;

  message('Connecting to your new workspace... (the browser opens and closes on its own)');
  const result = await authenticate({
    mode: 'login',
    profile,
    organization: loginId,
    signal: browserSignal(interrupt),
  }).catch((err: unknown) => {
    warn(`Workspace ${loginId} was created. Run \`confidence login\` to log in to it.`);
    throw err;
  });

  getTelemetry().updateRegion(result.region);
  getTelemetry().track(signupCompleted());
  message(
    [
      '',
      `Workspace ${displayName} (${loginId}) is ready.`,
      `Region: ${result.region}`,
      `Logged in as ${user.email ?? 'unknown'}`,
      `Open it at ${CONFIDENCE_SITE_URL}`,
    ].join('\n'),
  );
  if (env(ENV_VARS.token)) {
    warn(
      'CONFIDENCE_TOKEN is set and overrides saved credentials. Unset it to use the new account.',
    );
  }
}

async function waitForVerifiedEmail(
  token: string,
  interactive: boolean,
  signal: AbortSignal,
): Promise<UserInfo> {
  let user = await fetchUserInfo(token, signal);
  while (user.emailVerified === false) {
    if (!interactive)
      throw new Error(`${EMAIL_NOT_VERIFIED} Then run \`confidence signup\` again.`);
    message(EMAIL_NOT_VERIFIED);
    const verified = await confirm({ message: 'Have you verified your email?', default: true });
    if (!verified) throw new SignupAborted();
    user = await fetchUserInfo(token, signal);
  }
  return user;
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
  const confirmed = await confirm({
    message: `Already logged in as ${who}. Create a new account and replace these credentials?`,
    default: false,
  });
  if (!confirmed) throw new SignupAborted();
}

function browserSignal(interrupt: AbortSignal): AbortSignal {
  return AbortSignal.any([interrupt, AbortSignal.timeout(AUTH_TIMEOUT_MS)]);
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
