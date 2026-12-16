import {
  authenticateWithDevice,
  DeviceLoginError,
  extractAccountName,
  keepDeviceSession,
  fetchUserInfo,
  identifyWithDevice,
  type AuthResult,
  type DeviceAuthorization,
} from '../auth/index.js';
import { createAccount, isCountrySupported } from './client.js';
import { COUNTRY_NOT_SUPPORTED, describeAccountFailure } from './messages.js';
import type { CreatedAccount, NewAccount } from './types.js';

type DeviceOptions = {
  openBrowser?: boolean;
  onPrompt?: (auth: DeviceAuthorization) => void;
  signal?: AbortSignal;
};

/** The workspace exists, but signing in to it failed, was cancelled, or picked another one. */
export class SignInAfterCreateFailed extends Error {
  constructor(
    readonly account: CreatedAccount,
    readonly cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : String(cause));
  }
}

/** Checks the country, then signs in without a workspace. Returns the unsaved signup token. */
export async function startSignup(opts: DeviceOptions = {}): Promise<string> {
  if (!(await isCountrySupported(opts.signal))) throw new Error(COUNTRY_NOT_SUPPORTED);
  return (await identifyWithDevice(opts)).accessToken;
}

export async function createWorkspace(
  token: string,
  account: NewAccount,
  signal?: AbortSignal,
): Promise<CreatedAccount> {
  const result = await createAccount(token, account, signal);
  if (!result.ok) throw new Error(describeAccountFailure(result));
  return result.account;
}

/** Signs in to the new workspace and saves it as the profile's session. */
export async function signInToWorkspace(
  account: CreatedAccount,
  opts: DeviceOptions & { profile?: string } = {},
): Promise<AuthResult> {
  try {
    const result = await authenticateWithDevice(opts);
    if (result.workspace !== account.name) {
      throw new DeviceLoginError(
        `You signed in to ${result.workspace ?? 'another workspace'}, not ${account.displayName}. Pick ${account.displayName}.`,
        'restart',
      );
    }
    return result;
  } catch (err) {
    throw new SignInAfterCreateFailed(account, err);
  }
}

export type SignupSteps = {
  profile?: string;
  openBrowser?: boolean;
  signal?: AbortSignal;
  onPrompt: (auth: DeviceAuthorization, step: 'identify' | 'workspace') => void;
  /** Resolves to check again; throws to stop. */
  onEmailNotVerified: () => Promise<void>;
  collectDetails: (email: string | undefined) => Promise<NewAccount>;
  /**
   * The browser sign-in picked a workspace the user is already in. A login can only have one
   * workspace, so resolve `true` to sign in to it; otherwise signup stops.
   */
  offerExistingWorkspace: (workspace: string) => Promise<boolean>;
};

/**
 * Signup end to end: identify, verified email, workspace details, create, sign in to it. Without
 * `account`, the user signed in to a workspace they were already in.
 */
export async function runSignup(
  steps: SignupSteps,
): Promise<{ account?: CreatedAccount; auth: AuthResult }> {
  const { profile, openBrowser, signal } = steps;
  const token = await startSignup({
    openBrowser,
    signal,
    onPrompt: (auth) => steps.onPrompt(auth, 'identify'),
  });
  const existing = extractAccountName(token);
  if (existing) {
    if (!(await steps.offerExistingWorkspace(existing))) {
      throw new Error(describeAccountFailure({ reason: 'already-has-account', message: '' }));
    }
    return { auth: keepDeviceSession(token, profile) };
  }
  let user = await fetchUserInfo(token, signal);
  while (user.emailVerified === false) {
    await steps.onEmailNotVerified();
    user = await fetchUserInfo(token, signal);
  }
  const account = await createWorkspace(token, await steps.collectDetails(user.email), signal);
  const auth = await signInToWorkspace(account, {
    profile,
    openBrowser,
    signal,
    onPrompt: (prompt) => steps.onPrompt(prompt, 'workspace'),
  });
  return { account, auth };
}
