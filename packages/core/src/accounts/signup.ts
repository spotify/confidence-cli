import {
  authenticateWithDevice,
  identifyWithDevice,
  type AuthResult,
  type PromptOptions,
} from '../auth/index.js';
import { createAccount, isCountrySupported } from './client.js';
import { COUNTRY_NOT_SUPPORTED, describeAccountFailure } from './messages.js';
import type { CreatedAccount, NewAccount } from './types.js';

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
export async function startSignup(opts: PromptOptions = {}): Promise<string> {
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

/** Saves the sign-in as the profile's session; picking another workspace is refused unsaved. */
export async function signInToWorkspace(
  account: CreatedAccount,
  opts: PromptOptions & { profile?: string } = {},
): Promise<AuthResult> {
  try {
    return await authenticateWithDevice({ ...opts, workspace: account });
  } catch (err) {
    throw new SignInAfterCreateFailed(account, err);
  }
}
