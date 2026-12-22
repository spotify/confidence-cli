import type { CreateAccountFailure } from './types.js';

const SUPPORT_EMAIL = 'confidence-support@spotify.com';

export const COUNTRY_NOT_SUPPORTED = "Confidence sign-up isn't available in your country yet.";

export const ALREADY_HAS_ACCOUNT = 'You already have a Confidence account. Log in to it instead.';

/** Asked when the signup sign-in picked a workspace the user is already in. */
export function alreadyInWorkspace(workspace: string): string {
  return `You're already in ${workspace}, and a login can only have one workspace. Sign in to it?`;
}

export const EMAIL_NOT_VERIFIED =
  'Your email address is not verified yet. Check your inbox for a verification link from Confidence.';

/** Why a workspace couldn't be created, and what to do next, in plain English. */
export function describeAccountFailure(failure: {
  reason: CreateAccountFailure;
  message: string;
}): string {
  const { reason, message } = failure;
  switch (reason) {
    case 'work-email-required':
      return "Confidence requires a work email address. Free providers like Gmail aren't allowed.";
    case 'already-has-account':
      return ALREADY_HAS_ACCOUNT;
    case 'under-review':
      return `Your account is under review. Check your email for messages from Confidence, or contact ${SUPPORT_EMAIL}.`;
    case 'unauthorized':
      return 'Your sign-up session expired. Sign up again.';
    case 'invalid':
      return `The workspace details were rejected: ${message}`;
    case 'unavailable':
      return `The Confidence onboarding service is not responding (${message}). Try again in a moment.`;
    default: {
      const _exhaustive: never = reason satisfies never;
      throw new Error(`Unhandled failure: ${_exhaustive}`);
    }
  }
}
