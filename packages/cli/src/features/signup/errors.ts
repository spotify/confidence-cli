import type { CreatedAccount } from '@spotify-confidence/core';

export class SignupAborted extends Error {}

/** The workspace exists, but signing in to it failed or was cancelled. */
export class SignInAfterCreateFailed extends Error {
  constructor(
    readonly account: CreatedAccount,
    readonly cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : String(cause));
  }
}
