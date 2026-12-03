import confirm from '@inquirer/confirm';
import {
  createAccount,
  describeAccountFailure,
  type CreateAccountResult,
  type CreatedAccount,
  type NewAccount,
} from '@spotify-confidence/core';
import { message, warn } from '@output/index.js';
import { askAdminEmail, askLoginId } from './workspace-details.js';

const VERIFY_ATTEMPTS = 4;
const VERIFY_DELAY_MS = 2_000;

type Failure = Extract<CreateAccountResult, { ok: false }>;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const NEXT_STEPS = {
  'already-has-account': 'Run `confidence login`, or sign up with a different email.',
  unauthorized: 'Run `confidence signup` again.',
};

export function describeFailure(failure: Failure): string {
  return describeAccountFailure(failure, NEXT_STEPS);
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
