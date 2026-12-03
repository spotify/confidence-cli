import type { CreateAccountFailure } from './types.js';

const DISPLAY_NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} -]{2,31}$/u;

export const DISPLAY_NAME_RULES =
  '3-32 characters: letters, digits, spaces and hyphens, starting with a letter or digit.';

export function isValidDisplayName(displayName: string): boolean {
  return DISPLAY_NAME_PATTERN.test(displayName);
}

const SUPPORT_EMAIL = 'confidence-support@spotify.com';

/**
 * Why a workspace couldn't be created, in plain English. `nextSteps` appends what to do next
 * for reasons where that differs between the CLI and the wizard.
 */
export function describeAccountFailure(
  failure: { reason: CreateAccountFailure; message: string },
  nextSteps: Partial<Record<CreateAccountFailure, string>> = {},
): string {
  const text = baseMessage(failure);
  const next = nextSteps[failure.reason];
  return next ? `${text} ${next}` : text;
}

function baseMessage({ reason, message }: { reason: CreateAccountFailure; message: string }) {
  switch (reason) {
    case 'work-email-required':
      return "Confidence requires a work email address. Free providers like Gmail aren't allowed.";
    case 'already-has-account':
      return 'This login already has a Confidence account.';
    case 'email-not-verified':
      return 'Your email address is not verified yet. Check your inbox for a verification link from Confidence.';
    case 'under-review':
      return `Your account is under review. Check your email for messages from Confidence, or contact ${SUPPORT_EMAIL}.`;
    case 'name-taken':
      return 'That workspace name was just taken.';
    case 'unauthorized':
      return 'Your sign-up session expired.';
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
