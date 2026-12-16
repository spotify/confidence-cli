import {
  authenticateWithDevice,
  DeviceLoginError,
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
    cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
  }
}

/** Returns the unsaved signup token, which names no workspace unless the user already has one. */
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

/** Saves the sign-in as the profile's session; picking another workspace is refused. */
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
