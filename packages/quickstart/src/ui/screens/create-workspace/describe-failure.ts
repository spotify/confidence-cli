import { describeAccountFailure, type CreateAccountFailure } from '@spotify-confidence/core';

const NEXT_STEPS = {
  'already-has-account': 'Restart the wizard and log in instead.',
  'name-taken': 'Choose another.',
  unauthorized: 'Restart the wizard to sign up again.',
};

export function describeFailure(reason: CreateAccountFailure, message: string): string {
  return describeAccountFailure({ reason, message }, NEXT_STEPS);
}
