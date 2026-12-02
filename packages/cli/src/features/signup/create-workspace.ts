import confirm from '@inquirer/confirm';
import {
  createAccount,
  type CreateAccountResult,
  type CreatedAccount,
  type NewAccount,
} from '@spotify-confidence/core';
import { message, warn } from '@output/index.js';
import { askAdminEmail, askLoginId } from './workspace-details.js';

const VERIFY_ATTEMPTS = 4;
const VERIFY_DELAY_MS = 2_000;
const SUPPORT_EMAIL = 'confidence-support@spotify.com';

type Failure = Extract<CreateAccountResult, { ok: false }>;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Why a workspace couldn't be created, in plain English. */
export function describeFailure(failure: Failure): string {
  switch (failure.reason) {
    case 'work-email-required':
      return "Confidence requires a work email address. Free providers like Gmail aren't allowed.";
    case 'already-has-account':
      return 'This login already has a Confidence account. Run `confidence login`, or sign up with a different email.';
    case 'email-not-verified':
      return 'Your email address is not verified yet. Check your inbox for a verification link from Confidence.';
    case 'under-review':
      return `Your account is under review. Check your email for messages from Confidence, or contact ${SUPPORT_EMAIL}.`;
    case 'name-taken':
      return 'That workspace name was just taken.';
    case 'unauthorized':
      return 'Your sign-up session expired. Run `confidence signup` again.';
    case 'invalid':
      return `The workspace details were rejected: ${failure.message}`;
    case 'unavailable':
      return `The Confidence onboarding service is not responding (${failure.message}). Try again in a moment.`;
    default: {
      const _exhaustive: never = failure.reason satisfies never;
      throw new Error(`Unhandled failure: ${_exhaustive}`);
    }
  }
}

async function retryAfterVerification(
  token: string,
  account: NewAccount,
  signal: AbortSignal,
): Promise<CreateAccountResult> {
  const verified = await confirm({
    message: "Have you verified your email? We'll try again.",
    default: true,
  });
  if (!verified) return { ok: false, reason: 'email-not-verified', message: 'Not verified' };

  let result = await createAccount(token, account, signal);
  for (let attempt = 1; attempt < VERIFY_ATTEMPTS; attempt++) {
    if (result.ok || result.reason !== 'email-not-verified') return result;
    await sleep(VERIFY_DELAY_MS);
    signal.throwIfAborted();
    result = await createAccount(token, account, signal);
  }
  return result;
}

/**
 * Creates the workspace. In a terminal, re-asks for a taken name or a rejected admin email,
 * and waits for email verification; otherwise the first failure is returned.
 */
export async function createWorkspace(opts: {
  token: string;
  account: NewAccount;
  email: string | undefined;
  interactive: boolean;
  signal: AbortSignal;
}): Promise<{ ok: true; account: CreatedAccount } | Failure> {
  const { token, email, interactive, signal } = opts;
  let account = opts.account;

  message('\nCreating your workspace...');
  let result = await createAccount(token, account, signal);
  while (!result.ok && interactive) {
    if (result.reason === 'name-taken') {
      warn(describeFailure(result));
      account = { ...account, loginId: await askLoginId(email, account.loginId) };
    } else if (result.reason === 'work-email-required') {
      warn(describeFailure(result));
      account = { ...account, adminEmail: await askAdminEmail(undefined) };
    } else if (result.reason === 'email-not-verified') {
      message(describeFailure(result));
      const retried = await retryAfterVerification(token, account, signal);
      if (!retried.ok && retried.reason === 'email-not-verified') return retried;
      result = retried;
      continue;
    } else {
      return result;
    }
    result = await createAccount(token, account, signal);
  }
  return result;
}
