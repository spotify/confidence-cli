import type { CreateAccountFailure } from '@spotify-confidence/core';

export function describeFailure(reason: CreateAccountFailure, message: string): string {
  switch (reason) {
    case 'work-email-required':
      return "Confidence requires a work email address. Free providers like Gmail aren't allowed.";
    case 'already-has-account':
      return 'This login already has a Confidence account. Restart the wizard and log in instead.';
    case 'email-not-verified':
      return 'Your email address is not verified yet. Check your inbox for a link from Confidence.';
    case 'under-review':
      return 'Your account is under review. Check your email for messages from Confidence.';
    case 'name-taken':
      return 'That workspace name was just taken. Choose another.';
    case 'unauthorized':
      return 'Your sign-up session expired. Restart the wizard to sign up again.';
    case 'invalid':
      return `The workspace details were rejected: ${message}`;
    case 'unavailable':
      return `The Confidence onboarding service is not responding (${message}).`;
    default: {
      const _exhaustive: never = reason satisfies never;
      throw new Error(`Unhandled failure: ${_exhaustive}`);
    }
  }
}
