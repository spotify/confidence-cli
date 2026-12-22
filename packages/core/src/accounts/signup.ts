import {
  authenticateWithDevice,
  identifyWithDevice,
  readClaims,
  type AuthResult,
  type PromptOptions,
} from '../auth/index.js';
import { isCountrySupported } from './client.js';
import { COUNTRY_NOT_SUPPORTED } from './messages.js';
import type { CreatedAccount } from './types.js';

/** The workspace exists, but signing in to it failed, was cancelled, or picked another one. */
export class SignInAfterCreateFailed extends Error {
  constructor(
    readonly account: CreatedAccount,
    cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
  }
}

/** The signup sign-in. Its token is never saved; it creates the workspace. */
export type SignupIdentity = {
  token: string;
  /** A workspace the user is already in: a login can only have one, so none is created. */
  existingWorkspace?: string;
};

export async function startSignup(opts: PromptOptions = {}): Promise<SignupIdentity> {
  if (!(await isCountrySupported(opts.signal))) throw new Error(COUNTRY_NOT_SUPPORTED);
  const { accessToken: token } = await identifyWithDevice(opts);
  return { token, existingWorkspace: readClaims(token).accountName };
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
